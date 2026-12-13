import { expect, test } from 'bun:test';
import { McpRuntime } from '../src/server-mcp/runtime.ts';
import { createMcpConnection, disconnectMcpConnection } from '../src/server-mcp/service.ts';
import { listMcpConnections, setProjectConnection } from '../src/server-mcp/state.ts';
import { readAgentHome } from './agent-home.fixture.ts';
import { serverEffectRuntime, mcpIconResolver, suiteState } from './haus-agent-run.fixture.ts';

export function registerHumanSendEnqueuesDurableCases() {
    test('a human DM send enqueues durable pending work atomically with the message', async () => {
        const before = (await suiteState.harness.sql`
        select count(*)::int as n from agent_inbox
        where server_id = ${suiteState.serverId} and agent_id = ${suiteState.agentId}
    `) as { n: number }[];

        await suiteState.owner.trpc.chat.send.mutate({
            chatId: suiteState.captainChatId,
            content: 'Durable delivery, please.',
            nonce: 'human_wake_1',
            serverId: suiteState.serverId,
        });

        const after = (await suiteState.harness.sql`
        select content from agent_inbox
        where server_id = ${suiteState.serverId} and agent_id = ${suiteState.agentId}
        order by created_at desc limit 1
    `) as { content: string }[];
        const count = (await suiteState.harness.sql`
        select count(*)::int as n from agent_inbox
        where server_id = ${suiteState.serverId} and agent_id = ${suiteState.agentId}
    `) as { n: number }[];
        expect(count[0]?.n).toBe((before[0]?.n ?? 0) + 1);
        expect(after[0]?.content).toBe('Durable delivery, please.');
    });

    test('keeps MCP credentials on Server and grants one whole connection', async () => {
        const projectId = await readAgentHome(suiteState.harness.sql, suiteState.agentId);
        const member = { subject: 'user_run_owner', id: suiteState.ownerUserId };
        const runtime = new McpRuntime(suiteState.connection.db, serverEffectRuntime);
        const created = await createMcpConnection(
            suiteState.connection.db,
            runtime,
            mcpIconResolver,
            member,
            {
                auth: 'oauth',
                headers: {},
                name: 'Deterministic',
                oauthClientId: 'server-client',
                oauthClientSecret: 'server-secret',
                oauthScopes: [],
                serverId: suiteState.serverId,
                url: 'http://127.0.0.1:9999/mcp',
            }
        );
        const rows = (await suiteState.harness.sql`
        select auth, header_names, tools
        from mcp_connections where id = ${created.id}
    `) as { auth: string; header_names: string[]; tools: string[] }[];
        expect(rows[0]).toMatchObject({
            auth: 'oauth',
            header_names: [],
            tools: [],
        });
        expect(JSON.stringify(rows)).not.toContain('server-secret');
        const secrets = (await suiteState.harness.sql`
        select secret from mcp_secrets where connection_id = ${created.id}
    `) as { secret: Record<string, unknown> }[];
        expect(JSON.stringify(secrets[0]?.secret)).toContain('server-secret');
        await suiteState.harness.sql`
        update mcp_connections
        set account_label = 'Fixture account', connected = true, tools = ARRAY['echo']
        where id = ${created.id}
    `;
        await setProjectConnection(suiteState.connection.db, member, {
            connectionId: created.id,
            enabled: true,
            projectId,
            serverId: suiteState.serverId,
        });
        const grants = (await suiteState.harness.sql`
        select project_id, connection_id from project_mcp_connection_grants
        where server_id = ${suiteState.serverId} and project_id = ${projectId}
    `) as { connection_id: string; project_id: string }[];
        expect(grants).toEqual([{ connection_id: created.id, project_id: projectId }]);

        const listed = await listMcpConnections(
            suiteState.connection.db,
            member,
            suiteState.serverId
        );
        expect(listed.find((item) => item.id === created.id)).toMatchObject({
            grants: [{ connectionId: created.id, projectId }],
            status: 'online',
            tools: ['echo'],
        });
        await disconnectMcpConnection(suiteState.connection.db, runtime, member, {
            connectionId: created.id,
            serverId: suiteState.serverId,
        });
        const disconnectedSecrets = (await suiteState.harness.sql`
        select secret from mcp_secrets where connection_id = ${created.id}
    `) as { secret: Record<string, unknown> }[];
        expect(disconnectedSecrets[0]?.secret).toMatchObject({
            configuredClientInformation: {
                client_id: 'server-client',
                client_secret: 'server-secret',
            },
        });
        expect(
            (
                await suiteState.harness.sql`
            select count(*)::int as n from project_mcp_connection_grants
            where server_id = ${suiteState.serverId} and connection_id = ${created.id}
        `
            )[0]?.n
        ).toBe(0);
        await runtime.close();
    });

    test('Server discovers and invokes a granted remote MCP without Computer custody', async () => {
        const calls: Array<{ method: string; params?: Record<string, unknown> }> = [];
        const mcp = Bun.serve({
            fetch: async (request) => {
                if (request.method !== 'POST') {
                    return new Response(null, { status: 405 });
                }
                const message = (await request.json()) as {
                    id?: number;
                    method: string;
                    params?: Record<string, unknown>;
                };
                calls.push({ method: message.method, params: message.params });
                if (message.method === 'notifications/initialized') {
                    return new Response(null, { status: 202 });
                }
                const result =
                    message.method === 'initialize'
                        ? {
                              capabilities: { tools: {} },
                              protocolVersion: String(message.params?.protocolVersion),
                              serverInfo: { name: 'Server fixture', version: '1.0.0' },
                          }
                        : message.method === 'tools/list'
                          ? {
                                tools: [
                                    {
                                        description: 'Echo text from the fixture.',
                                        inputSchema: {
                                            additionalProperties: false,
                                            properties: { text: { type: 'string' } },
                                            required: ['text'],
                                            type: 'object',
                                        },
                                        name: 'echo',
                                    },
                                ],
                            }
                          : message.method === 'tools/call'
                            ? {
                                  content: [
                                      {
                                          text: String(
                                              (
                                                  message.params?.arguments as
                                                      | { text?: string }
                                                      | undefined
                                              )?.text ?? ''
                                          ),
                                          type: 'text',
                                      },
                                  ],
                              }
                            : null;
                return result === null
                    ? Response.json({
                          id: message.id,
                          jsonrpc: '2.0',
                          error: { code: -32_601, message: 'Method not found' },
                      })
                    : Response.json({ id: message.id, jsonrpc: '2.0', result });
            },
            hostname: '127.0.0.1',
            port: 0,
        });
        const runtime = new McpRuntime(suiteState.connection.db, serverEffectRuntime);
        try {
            const member = { subject: 'user_run_owner', id: suiteState.ownerUserId };
            const created = await createMcpConnection(
                suiteState.connection.db,
                runtime,
                mcpIconResolver,
                member,
                {
                    auth: 'none',
                    headers: {},
                    name: 'Server fixture',
                    oauthScopes: [],
                    serverId: suiteState.serverId,
                    url: `http://127.0.0.1:${mcp.port}/mcp`,
                }
            );
            await setProjectConnection(suiteState.connection.db, member, {
                connectionId: created.id,
                enabled: true,
                projectId: await readAgentHome(suiteState.harness.sql, suiteState.agentId),
                serverId: suiteState.serverId,
            });

            const tools = await runtime.listAgentTools(suiteState.serverId, suiteState.agentId);
            expect(tools).toHaveLength(1);
            expect(tools[0]?.description).toBe('Server fixture: Echo text from the fixture.');
            const result = await runtime.invoke({
                agentId: suiteState.agentId,
                args: { text: 'server-owned' },
                serverId: suiteState.serverId,
                toolName: tools[0]?.name ?? '',
            });
            expect(result).toMatchObject({
                content: [{ text: 'server-owned', type: 'text' }],
            });
            expect(calls.map((call) => call.method)).toContain('tools/call');
        } finally {
            await runtime.close();
            mcp.stop(true);
        }
    });
}
