import { invocationTimeoutMs, type McpPreset } from '@haus/api';
import type { EffectRuntime, TraceCarrier } from '@haus/effect';
import type { Client as MCPClient } from '@modelcontextprotocol/client';
import { eq } from 'drizzle-orm';
import { Effect, type Scope } from 'effect';
import { clearAmazonProductCache } from '../amazon-products/read-products.ts';
import { readAgentDisplayName, signGithubToolCall } from '../github/agent-signature.ts';
import type { GithubBot } from '../github/github-bot.ts';
import type { HostedMcpAccess } from '../hosted-mcp/supervisor.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { mcpConnectionsTable } from '../postgres/schema.ts';
import { resolveAccountLabel } from './account-label.ts';
import {
    authorizeToolConnection,
    missingGrantMessage,
    readGrantedConnections,
    toolNotOffered,
} from './agent-access.ts';
import { catalogTools } from './catalog-response.ts';
import { type ClientFactory, McpClientCache } from './client-cache.ts';
import { createConnectionClient } from './connection-client.ts';
import { type McpSecret, readMcpSecret, writeMcpSecret } from './connection-secret.ts';
import { asMcpArguments, McpDeniedError } from './errors.ts';
import { attachmentTool, invokeAttachment } from './gmail-attachment.ts';
import { invokeGoogle } from './google-consent.ts';
import { type GoogleReview, googleStopped } from './google-workspace.ts';
import { McpInventory } from './inventory.ts';
import { isGoogleWorkspace } from './oauth-clients.ts';
import { agentHasConnection } from './project-grants.ts';
import { markMcpSignInRequired } from './sign-in-required.ts';
import { callMcpTool, findModelTool, listAllTools, modelToolName } from './tool-catalog.ts';
import { narrowMcpToolResult } from './tool-result.ts';
import { classifyMcpUpstreamError } from './upstream-failure.ts';
import { runMcpUpstream } from './upstream-operation.ts';

const DEFAULT_DISCOVERY_TIMEOUT_MS = 5000;
const DEFAULT_INVOCATION_TIMEOUT_MS = invocationTimeoutMs.max;
const AMAZON_READ_TIMEOUT_MS = 30_000;
const DEFAULT_CLOSE_TIMEOUT_MS = 5000;

export interface McpToolDefinition {
    description: string;
    inputSchema: Record<string, unknown>;
    name: string;
    title: string | null;
}
export interface McpCatalogTool extends McpToolDefinition {
    searchText: string;
}
interface McpRuntimeOptions {
    clientFactory?: ClientFactory;
    closeTimeoutMs?: number;
    discoveryTimeoutMs?: number;
    githubBot?: GithubBot;
    hostedMcps?: HostedMcpAccess;
    inventoryIntervalMs?: number;
    invocationTimeoutMs?: number;
}
export class McpRuntime {
    readonly githubBot: GithubBot | undefined;
    readonly inventory: McpInventory;
    readonly hostedMcps: HostedMcpAccess | undefined;
    private readonly clients: McpClientCache;
    private readonly closeTimeoutMs: number;
    private readonly discoveryTimeoutMs: number;
    private readonly invocationTimeoutMs: number;
    constructor(
        private readonly db: HausDatabase,
        private readonly runtime: EffectRuntime<never>,
        options: McpRuntimeOptions = {}
    ) {
        this.githubBot = options.githubBot;
        this.hostedMcps = options.hostedMcps;
        this.closeTimeoutMs = options.closeTimeoutMs ?? DEFAULT_CLOSE_TIMEOUT_MS;
        this.discoveryTimeoutMs = options.discoveryTimeoutMs ?? DEFAULT_DISCOVERY_TIMEOUT_MS;
        this.invocationTimeoutMs = options.invocationTimeoutMs ?? DEFAULT_INVOCATION_TIMEOUT_MS;
        this.inventory = new McpInventory(
            db,
            (id) =>
                this.runUpstream(id, 'discovery', (client, signal) =>
                    listAllTools(client, {
                        signal,
                        timeout: this.discoveryTimeoutMs,
                        cacheMode: 'refresh',
                    })
                ),
            (id, cause) => this.inventoryFailed(id, cause),
            runtime,
            options.inventoryIntervalMs
        );
        this.clients = new McpClientCache(
            runtime,
            options.clientFactory ??
                ((connectionId, signal, scope) => this.createClient(connectionId, signal, scope))
        );
    }
    async discover(connectionId: string, preset: McpPreset | null = null) {
        return await this.runUpstream(connectionId, 'discovery', async (client, signal) => {
            const timeout = this.discoveryTimeoutMs;
            const definitions = await listAllTools(client, { signal, timeout });
            const tools = definitions.map((tool) => tool.name);
            return {
                accountLabel: await resolveAccountLabel(client, { preset, signal, timeout, tools }),
                definitions,
                instructions: client.getInstructions(),
                serverInfoIcons: client.getServerVersion()?.icons,
                tools,
            };
        });
    }
    async listAgentTools(
        serverId: string,
        agentId: string,
        _traceContext?: TraceCarrier,
        signal?: AbortSignal
    ) {
        signal?.throwIfAborted();
        const scope = { serverId, agentId };
        const connections = await readGrantedConnections(this.db, scope);
        const definitions = await Promise.all(
            connections.map(async (connection) => {
                if (!(await agentHasConnection(this.db, scope, connection.id))) {
                    return [];
                }
                return catalogTools(connection, this.inventory.read(connection.id));
            })
        );
        return definitions.flat();
    }
    async invoke(input: {
        reviewGoogle?: GoogleReview;
        agentId: string;
        args: unknown;
        serverId: string;
        toolName: string;
        traceContext?: TraceCarrier;
        signal?: AbortSignal;
    }) {
        const args = asMcpArguments(input.args);
        const scope = { serverId: input.serverId, agentId: input.agentId };
        const connection = await authorizeToolConnection(this.db, scope, input.toolName);
        const { id } = connection;
        const outcome = await this.runUpstream(
            id,
            'invocation',
            async (client, signal) => {
                const options = { signal, timeout: this.invocationTimeoutMs };
                if (
                    connection.preset === 'gmail' &&
                    input.toolName === modelToolName(id, attachmentTool.name)
                ) {
                    return {
                        kind: 'called',
                        result: await invokeAttachment(this.db, scope, id, args, signal),
                    } as const;
                }
                const tool = await findModelTool(client, id, input.toolName, options);
                if (!tool) {
                    return { kind: 'absent' } as const;
                }
                if (!(await agentHasConnection(this.db, scope, id))) {
                    return { kind: 'revoked' } as const;
                }
                signal.throwIfAborted();
                if (isGoogleWorkspace(connection.preset)) {
                    return await invokeGoogle(this.db, scope, id, client, tool.name, args, options);
                }
                return {
                    kind: 'called',
                    result: await callMcpTool(client, {
                        arguments: await signGithubToolCall({
                            args,
                            readAgentName: () => readAgentDisplayName(this.db, scope),
                            readPreset: async () => connection.preset,
                            toolName: tool.name,
                        }),
                        definition: tool,
                        name: tool.name,
                        options,
                    }),
                } as const;
            },
            input.traceContext,
            input.signal
        );
        if (outcome.kind === 'absent') {
            throw toolNotOffered(connection, input.toolName);
        }
        if (outcome.kind === 'revoked') {
            throw new McpDeniedError(missingGrantMessage(connection.name));
        }
        if (outcome.kind === 'challenge') {
            return input.reviewGoogle
                ? await input.reviewGoogle(outcome)
                : googleStopped('Google requires a human review.');
        }
        return narrowMcpToolResult(outcome.result);
    }
    async closeConnection(connectionId: string) {
        this.inventory.forget(connectionId);
        clearAmazonProductCache(this);
        await this.clients.closeConnection(connectionId, this.closeTimeoutMs);
    }
    async readAmazonProducts(connectionId: string, args: Record<string, unknown>) {
        return await this.runUpstream(
            connectionId,
            'invocation',
            (client, signal) =>
                callMcpTool(client, {
                    name: 'rankwrangler_product',
                    arguments: args,
                    options: { signal, timeout: AMAZON_READ_TIMEOUT_MS },
                }),
            undefined,
            undefined,
            AMAZON_READ_TIMEOUT_MS
        );
    }
    async close() {
        await this.inventory.close();
        await this.clients.closeAll(this.closeTimeoutMs);
    }
    async readConnection(connectionId: string) {
        const [connection] = await this.db
            .select()
            .from(mcpConnectionsTable)
            .where(eq(mcpConnectionsTable.id, connectionId))
            .limit(1);
        if (!connection) {
            throw new Error('MCP connection was not found.');
        }
        return connection;
    }
    readSecret(connectionId: string) {
        return readMcpSecret(this.db, connectionId);
    }
    writeSecret(connectionId: string, secret: McpSecret) {
        return writeMcpSecret(this.db, connectionId, secret);
    }
    ownsClient(connectionId: string, client: MCPClient) {
        return this.clients.owns(connectionId, client);
    }
    private createClient(connectionId: string, signal: AbortSignal, scope: Scope.CloseableScope) {
        return createConnectionClient(this, connectionId, signal, { runtime: this.runtime, scope });
    }
    start() {
        return this.inventory.start();
    }
    inventoryFailed(connectionId: string, cause: unknown) {
        const failure = classifyMcpUpstreamError(cause, 'discovery');
        this.runtime.runSync(
            Effect.logWarning(
                'MCP inventory refresh failed; retaining the last successful catalog'
            ).pipe(
                Effect.annotateLogs({
                    connectionId,
                    operation: 'mcp.inventory',
                    failureKind: failure.failureKind,
                    code: failure.code,
                })
            )
        );
    }
    private async runUpstream<T>(
        connectionId: string,
        operation: 'discovery' | 'invocation',
        use: (client: MCPClient, signal: AbortSignal) => Promise<T>,
        traceContext?: TraceCarrier,
        signal?: AbortSignal,
        invocationTimeout = this.invocationTimeoutMs
    ) {
        try {
            return await runMcpUpstream({
                clients: this.clients,
                signal,
                connectionId,
                operation,
                traceContext,
                timeoutMs: operation === 'discovery' ? this.discoveryTimeoutMs : invocationTimeout,
                use,
            });
        } catch (cause) {
            await markMcpSignInRequired(this.db, connectionId, cause).catch((error: unknown) =>
                this.runtime.runSync(
                    Effect.logWarning('Could not mark the MCP connection sign-in required').pipe(
                        Effect.annotateLogs({
                            connectionId,
                            error: error instanceof Error ? error.name : 'unknown',
                        })
                    )
                )
            );
            throw cause;
        }
    }
}
