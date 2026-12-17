import { randomBytes } from 'node:crypto';
import type { McpPreset } from '@haus/api';
import { eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { mcpConnectionsTable } from '../postgres/schema.ts';
import { mcpUpdatedTopic } from '../realtime/topics.ts';
import { summarizeInstructions } from './instructions-summary.ts';
import { completeMcpAuthorization, startMcpAuthorization } from './oauth-sign-in.ts';
import type { McpRuntime } from './runtime.ts';

interface OAuthAttempt {
    operatorId?: string;
    connectionId: string;
    expiresAt: number;
    redirectUrl: string;
}

export type McpOAuthCallbackResult =
    | { status: 'complete' }
    | { status: 'expired' }
    | { status: 'failed' };

export type McpSignedInHook = (connection: {
    id: string;
    preset: McpPreset | null;
    serverId: string;
}) => Promise<void>;

export class McpOAuthRelay {
    private readonly attempts = new Map<string, OAuthAttempt>();

    constructor(
        private readonly db: HausDatabase,
        private readonly runtime: McpRuntime,
        private readonly now: () => number = Date.now,
        private readonly ttlMs = 5 * 60_000,
        private readonly afterSignIn: McpSignedInHook | null = null
    ) {}

    async start(input: {
        operatorId?: string;
        allowAuthorizationServerOrigin: boolean;
        connectionId: string;
        redirectUrl: string;
    }) {
        validateRedirectUrl(input.redirectUrl);
        this.removeExpired();
        const routingState = randomBytes(32).toString('base64url');
        this.attempts.set(routingState, {
            operatorId: input.operatorId,
            connectionId: input.connectionId,
            expiresAt: this.now() + this.ttlMs,
            redirectUrl: input.redirectUrl,
        });
        try {
            const result = await startMcpAuthorization(this.runtime, {
                ...input,
                routingState,
            });
            if (result.status !== 'ready') {
                this.attempts.delete(routingState);
            }
            return result;
        } catch (cause) {
            this.attempts.delete(routingState);
            throw cause;
        }
    }

    async complete(state: string, code: string, iss?: string) {
        const attempt = this.attempts.get(state);
        this.attempts.delete(state);
        if (!attempt || attempt.expiresAt <= this.now()) {
            return { status: 'expired' } satisfies McpOAuthCallbackResult;
        }
        try {
            await completeMcpAuthorization(this.runtime, {
                operatorId: attempt.operatorId,
                code,
                iss,
                connectionId: attempt.connectionId,
                redirectUrl: attempt.redirectUrl,
                state,
            });
            await this.runtime.closeConnection(attempt.connectionId);
            const { preset } = await this.runtime.readConnection(attempt.connectionId);
            const discovery = await this.runtime.discover(attempt.connectionId, preset);
            const [updated] = await this.db
                .update(mcpConnectionsTable)
                .set({
                    accountLabel: discovery.accountLabel,
                    connected: true,
                    summary: summarizeInstructions(discovery.instructions),
                    tools: [...new Set(discovery.tools)].sort(),
                })
                .where(eq(mcpConnectionsTable.id, attempt.connectionId))
                .returning({ serverId: mcpConnectionsTable.serverId });
            await this.runtime.inventory.record(attempt.connectionId, discovery.definitions);
            if (updated) {
                mcpUpdatedTopic.announce({ serverId: updated.serverId });
                await this.afterSignIn?.({
                    id: attempt.connectionId,
                    preset,
                    serverId: updated.serverId,
                }).catch((error: unknown) => {
                    console.error(
                        `[haus] post-sign-in work failed for connection ${attempt.connectionId}`,
                        error instanceof Error ? error.name : 'unknown error'
                    );
                });
            }
            return { status: 'complete' } satisfies McpOAuthCallbackResult;
        } catch (error) {
            console.error(
                `[haus] MCP OAuth callback failed for connection ${attempt.connectionId}`,
                error
            );
            return { status: 'failed' } satisfies McpOAuthCallbackResult;
        }
    }

    private removeExpired() {
        const now = this.now();
        for (const [state, attempt] of this.attempts) {
            if (attempt.expiresAt <= now) {
                this.attempts.delete(state);
            }
        }
    }
}

function validateRedirectUrl(value: string) {
    const url = new URL(value);
    const loopback = ['127.0.0.1', '[::1]', 'localhost'].includes(url.hostname);
    if (
        url.pathname !== '/mcp/oauth/callback' ||
        url.search ||
        url.hash ||
        (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback))
    ) {
        throw new Error('The MCP OAuth callback URL is invalid.');
    }
}
