import { expect, test } from 'bun:test';
import { recordAgentTurnSummary } from '../src/server-agents/record-agent-turn.ts';
import { McpDeniedError, type McpUpstreamError } from '../src/server-mcp/errors.ts';
import { McpRuntime } from '../src/server-mcp/runtime.ts';
import { modelToolName } from '../src/server-mcp/tool-catalog.ts';
import {
    serverEffectRuntime,
    computerId,
    mintRunner,
    invokeAgentMcp,
    suiteState,
} from './haus-agent-run.fixture.ts';
import { createMcpFixture } from './mcp.fixture.ts';

export function registerSlowMcpDiscoveryBoundedCases() {
    test('a slow MCP discovery is bounded without hiding healthy granted tools', async () => {
        const healthyId = 'mcp_healthyruntime00';
        const slowId = 'mcp_slowruntime00000';
        const healthy = createMcpFixture({
            toolName: 'healthy_echo',
        });
        const slow = createMcpFixture({
            delayMs: 600_000,
            toolName: 'slow_echo',
        });
        const runtime = new McpRuntime(suiteState.connection.db, serverEffectRuntime, {
            discoveryTimeoutMs: 1000,
        });
        try {
            for (const fixture of [
                { id: healthyId, server: healthy, tool: 'healthy_echo' },
                { id: slowId, server: slow, tool: 'slow_echo' },
            ]) {
                await suiteState.harness.sql`
                insert into mcp_connections (
                    id, account_label, server_id, name, auth, url, connected,
                    header_names, preset, tools
                ) values (
                    ${fixture.id}, 'Fixture', ${suiteState.serverId}, ${fixture.tool}, 'none',
                    ${`http://127.0.0.1:${fixture.server.port}/mcp`}, true,
                    ARRAY[]::text[], null, ARRAY[${fixture.tool}]
                )
            `;
                await suiteState.harness.sql`
                insert into mcp_secrets (connection_id, secret)
                values (
                    ${fixture.id},
                    ${{ approvedAuthorizationServerOrigins: [], headers: {}, oauthScopes: [] }}::jsonb
                )
            `;
                await suiteState.harness.sql`
                insert into project_mcp_connection_grants (server_id, project_id, connection_id)
                select server_id, home_project_id, ${fixture.id} from agents where id = ${suiteState.agentId}
            `;
            }

            await runtime.start();
            const tools = await runtime.listAgentTools(suiteState.serverId, suiteState.agentId);
            expect(tools.map((tool) => tool.name)).toEqual([
                modelToolName(healthyId, 'healthy_echo'),
            ]);
        } finally {
            await runtime.close();
            healthy.stop(true);
            slow.stop(true);
            await suiteState.harness.sql`
            delete from mcp_connections where id in (${healthyId}, ${slowId})
        `;
        }
    });

    test('MCP invocation distinguishes revoked access, timeout, and upstream auth', async () => {
        const timeoutId = 'mcp_timeoutruntime00';
        const authId = 'mcp_authruntime00000';
        const timeout = createMcpFixture({ delayMs: 200, toolName: 'wait' });
        const auth = Bun.serve({
            fetch: () => new Response('reauthorize', { status: 401 }),
            hostname: '127.0.0.1',
            port: 0,
        });
        const runtime = new McpRuntime(suiteState.connection.db, serverEffectRuntime, {
            discoveryTimeoutMs: 25,
            invocationTimeoutMs: 25,
        });
        try {
            for (const fixture of [
                { id: timeoutId, server: timeout, tool: 'wait' },
                { id: authId, server: auth, tool: 'reauthorize' },
            ]) {
                await suiteState.harness.sql`
                insert into mcp_connections (
                    id, account_label, server_id, name, auth, url, connected,
                    header_names, preset, tools
                ) values (
                    ${fixture.id}, 'Fixture', ${suiteState.serverId}, ${fixture.tool}, 'none',
                    ${`http://127.0.0.1:${fixture.server.port}/mcp`}, true,
                    ARRAY[]::text[], null, ARRAY[${fixture.tool}]
                )
            `;
                await suiteState.harness.sql`
                insert into mcp_secrets (connection_id, secret)
                values (
                    ${fixture.id},
                    ${{ approvedAuthorizationServerOrigins: [], headers: {}, oauthScopes: [] }}::jsonb
                )
            `;
                await suiteState.harness.sql`
                insert into project_mcp_connection_grants (server_id, project_id, connection_id)
                select server_id, home_project_id, ${fixture.id} from agents where id = ${suiteState.agentId}
            `;
            }

            await suiteState.harness.sql`
            delete from project_mcp_connection_grants
            where server_id = ${suiteState.serverId} and connection_id = ${timeoutId}
        `;
            await expect(
                runtime.invoke({
                    agentId: suiteState.agentId,
                    args: {},
                    serverId: suiteState.serverId,
                    toolName: modelToolName(timeoutId, 'wait'),
                })
            ).rejects.toBeInstanceOf(McpDeniedError);

            await suiteState.harness.sql`
            insert into project_mcp_connection_grants (server_id, project_id, connection_id)
            select server_id, home_project_id, ${timeoutId} from agents where id = ${suiteState.agentId}
        `;
            await expect(
                runtime.invoke({
                    agentId: suiteState.agentId,
                    args: {},
                    serverId: suiteState.serverId,
                    toolName: modelToolName(timeoutId, 'wait'),
                })
            ).rejects.toMatchObject<Partial<McpUpstreamError>>({ code: 'MCP_TIMEOUT' });
            await expect(
                runtime.invoke({
                    agentId: suiteState.agentId,
                    args: {},
                    serverId: suiteState.serverId,
                    toolName: modelToolName(authId, 'reauthorize'),
                })
            ).rejects.toMatchObject<Partial<McpUpstreamError>>({
                code: 'MCP_AUTH_REQUIRED',
            });

            const runner = await mintRunner({
                chatId: suiteState.captainChatId,
                runId: 'run_mcp_errors',
            });
            const deniedResponse = await invokeAgentMcp(runner.runnerToken, {
                args: {},
                toolName: modelToolName('mcp_notgranted0000', 'missing'),
            });
            expect(deniedResponse).toMatchObject({
                body: { code: 'MCP_DENIED' },
                status: 403,
            });
            const authResponse = await invokeAgentMcp(runner.runnerToken, {
                args: {},
                toolName: modelToolName(authId, 'reauthorize'),
            });
            expect(authResponse).toMatchObject({
                body: { code: 'MCP_AUTH_REQUIRED' },
                status: 424,
            });
        } finally {
            await runtime.close();
            timeout.stop(true);
            auth.stop(true);
            await suiteState.harness.sql`
            delete from mcp_connections where id in (${timeoutId}, ${authId})
        `;
        }
    });

    test('records a compact turn summary and fails closed on cross-Computer claims', async () => {
        const summary = {
            activity: {
                operations: [
                    {
                        category: 'running_command' as const,
                        completed: 2,
                        failed: 0,
                        interrupted: 0,
                    },
                ],
            },
            agentId: suiteState.agentId,
            endedAt: '2026-07-27T00:00:01.000Z',
            messageCount: 1,
            modelId: 'gpt-test',
            outputProduced: true,
            runId: 'run_turn_1',
            runtimeId: 'codex',
            startedAt: '2026-07-27T00:00:00.000Z',
            status: 'completed' as const,
            summary: 'Sent 1 message(s).',
            tokenUsage: {
                cacheReadTokens: 8,
                cacheWriteTokens: 2,
                inputTokens: 10,
                outputTokens: 5,
                totalTokens: 15,
            },
            type: 'turn' as const,
        };
        await recordAgentTurnSummary(suiteState.connection.db, computerId, summary);
        const rows = (await suiteState.harness.sql`
        select activity, status, message_count, model_id, runtime_id, total_tokens, token_usage_reported
        from agent_turns
        where server_id = ${suiteState.serverId} and agent_id = ${suiteState.agentId} and run_id = 'run_turn_1'
    `) as {
            activity: { operations: Array<{ category: string; completed: number }> };
            message_count: number;
            model_id: string;
            runtime_id: string;
            status: string;
            token_usage_reported: boolean;
            total_tokens: number;
        }[];
        expect(rows).toHaveLength(1);
        expect(rows[0]).toMatchObject({
            activity: { operations: [{ category: 'running_command', completed: 2 }] },
            message_count: 1,
            model_id: 'gpt-test',
            runtime_id: 'codex',
            status: 'completed',
            token_usage_reported: true,
            total_tokens: 15,
        });

        await recordAgentTurnSummary(suiteState.connection.db, 'cmp_notowner00000000', {
            ...summary,
            runId: 'run_turn_foreign',
        });
        const foreign = (await suiteState.harness.sql`
        select count(*)::int as n from agent_turns where run_id = 'run_turn_foreign'
    `) as { n: number }[];
        expect(foreign[0]?.n).toBe(0);
    });
}
