import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { googleBinding } from '../src/server-mcp/google-workspace.ts';
import { modelToolName } from '../src/server-mcp/tool-catalog.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';

const fixture = agentCreationFixture();
const connectionId = createOpaqueId('mcp');
const calls: Record<string, unknown>[] = [];
let token: string;
const google = Bun.serve({
    port: 0,
    hostname: '127.0.0.1',
    async fetch(request) {
        if (request.method !== 'POST') {
            return new Response(null, { status: 405 });
        }
        const { method, id, params } = (await request.json()) as {
            method: string;
            id: number;
            params: Record<string, unknown>;
        };
        const reply = (result: unknown) => Response.json({ id, jsonrpc: '2.0', result });
        if (method === 'server/discover') {
            return reply({
                resultType: 'complete',
                supportedVersions: ['2026-07-28'],
                capabilities: { tools: {} },
                _meta: {
                    'io.modelcontextprotocol/serverInfo': { name: 'Test Gmail', version: '1' },
                },
            });
        }
        if (method === 'tools/list') {
            return reply({
                resultType: 'complete',
                ttlMs: 300000,
                cacheScope: 'private',
                tools: ['send_message', 'get_thread'].map((name) => ({
                    name,
                    inputSchema: { type: 'object' },
                })),
            });
        }
        if (method !== 'tools/call') {
            return new Response(null, { status: 405 });
        }
        calls.push(params);
        if (params.name === 'get_thread' || params.requestState === 'opaque-test-state') {
            return reply({ resultType: 'complete', content: [{ type: 'text', text: 'ok' }] });
        }
        return reply({
            resultType: 'input_required',
            requestState: 'opaque-test-state',
            inputRequests: {
                approval_choice: {
                    method: 'elicitation/create',
                    params: {
                        mode: 'form',
                        message:
                            (params.arguments as { to: string }).to === 'long@example.test'
                                ? 'x'.repeat(281)
                                : 'Deliver the test note to Ada?',
                        requestedSchema: {
                            type: 'object',
                            required: ['approval_choice'],
                            properties: {
                                approval_choice: {
                                    type: 'string',
                                    title: 'Allow Gmail to send this message?',
                                    enum: ['ALLOW_ONCE', 'DENY_ONCE'],
                                    enumNames: ['Allow once', 'Deny'],
                                },
                            },
                        },
                    },
                },
            },
        });
    },
});
beforeAll(async () => {
    const { serverId, orbitAgentId, owner, harness, ownerUserId } = fixture;
    const chat = await openCaptainChat(owner, { serverId, agentId: orbitAgentId });
    token = (await fixture.mintRunner('run_google_workspace', orbitAgentId, chat.id)).token;
    await harness.sql`insert into mcp_connections(id,server_id,preset,name,url,auth,connected,header_names,tools)
        values (${connectionId},${serverId},'gmail','Gmail',${google.url.href},'none',true,'{}','{}')`;
    await harness.sql`insert into mcp_secrets(connection_id,secret) values(${connectionId},${{ headers: {}, oauthScopes: [], googleAccount: { operatorId: ownerUserId, generation: 'one' } }}::jsonb)`;
    await harness.sql`insert into project_mcp_connection_grants(server_id,project_id,connection_id)
        select server_id,home_project_id,${connectionId} from agents where id=${orbitAgentId}`;
});
afterAll(async () => {
    await google.stop(true);
});

async function invoke(tool: string, to: string) {
    const res = await fetch(new URL('/api/agent/mcp/invoke', fixture.harness.url), {
        body: JSON.stringify({ toolName: modelToolName(connectionId, tool), args: { to } }),
        headers: {
            authorization: 'Bearer ' + token,
            'content-type': 'application/json',
            'x-haus-mcp-request-id': crypto.randomUUID(),
        },
        method: 'POST',
    });
    return await res.json();
}

test('normal reads work, and an exact human approval can be used only once', async () => {
    expect(await invoke('get_thread', 'test')).toMatchObject({
        result: { content: [{ text: 'ok' }] },
    });
    const first = await invoke('send_message', 'ada@example.test');
    expect(JSON.stringify(first)).not.toContain('opaque-test-state');
    expect(first).toMatchObject({ result: { isError: true } });
    const [decision] = await fixture.harness
        .sql`select d.id,d.addressee_user_id,d.options from decisions d join google_approvals a on a.decision_id=d.id where a.connection_id=${connectionId}`;
    expect(decision).toMatchObject({
        addressee_user_id: fixture.ownerUserId,
        options: ['Don’t allow', 'Allow once'],
    });
    expect(await invoke('send_message', 'ada@example.test')).toMatchObject({
        result: { isError: true },
    });
    expect(calls).toHaveLength(2);
    expect(calls.at(-1)).toMatchObject({
        _meta: { 'io.modelcontextprotocol/clientCapabilities': { elicitation: { form: {} } } },
    });
    await fixture.owner.trpc.decision.answer.mutate({
        serverId: fixture.serverId,
        nonce: crypto.randomUUID(),
        decisionId: decision.id,
        answer: { kind: 'option', optionIndex: 1 },
    });
    const attempts = await Promise.all([
        invoke('send_message', 'ada@example.test'),
        invoke('send_message', 'ada@example.test'),
    ]);
    expect(attempts).toContainEqual({ result: { content: [{ type: 'text', text: 'ok' }] } });
    expect(calls).toHaveLength(3);
    expect(calls.at(-1)).toMatchObject({
        arguments: { to: 'ada@example.test' },
        requestState: 'opaque-test-state',
        inputResponses: {
            approval_choice: { action: 'accept', content: { approval_choice: 'ALLOW_ONCE' } },
        },
    });
});

test('approval identifies the agent, account, grant, tool and every argument regardless of key order', () => {
    const base = {
        agentId: 'a',
        connectionId: 'b',
        generation: 'g',
        grant: 'p',
        name: 'send_message',
        args: { to: 'ada', body: 'hi' },
    };
    const key = googleBinding(base);
    expect(googleBinding({ ...base, args: { body: 'hi', to: 'ada' } })).toBe(key);
    for (const change of [
        { agentId: 'x' },
        { connectionId: 'x' },
        { generation: 'x' },
        { grant: 'x' },
        { name: 'other' },
        { args: { to: 'bo', body: 'hi' } },
    ]) {
        expect(googleBinding({ ...base, ...change })).not.toBe(key);
    }
});

async function readCaptainHistory() {
    const history = await fetch(
        new URL('/api/agent/history?target=captain:@orbit&limit=50', fixture.harness.url),
        { headers: { authorization: 'Bearer ' + token } }
    );
    expect(history.status).toBe(200);
    await history.json();
}

test('declining a Google Decision returns only the denial and never an allow', async () => {
    await readCaptainHistory();
    const recipient = 'declined@example.test';
    const first = await invoke('send_message', recipient);
    expect(first).toMatchObject({ result: { isError: true } });
    const [row] = await fixture.harness
        .sql`select d.id from decisions d join google_approvals g on g.decision_id=d.id where g.connection_id=${connectionId} and d.status='open'`;
    expect(row?.id).toBeTruthy();
    await fixture.owner.trpc.decision.answer.mutate({
        serverId: fixture.serverId,
        nonce: crypto.randomUUID(),
        decisionId: row.id,
        answer: { kind: 'option', optionIndex: 0 },
    });
    expect(await invoke('send_message', recipient)).toMatchObject({ result: { isError: true } });
    expect(calls.at(-1)).toMatchObject({
        inputResponses: {
            approval_choice: { action: 'accept', content: { approval_choice: 'DENY_ONCE' } },
        },
    });
});

test('an oversized preview is blocked without sending a partial Decision', async () => {
    const prior = await fixture.harness
        .sql`select decision_id from google_approvals where connection_id=${connectionId}`;
    const response = await invoke('send_message', 'long@example.test');
    expect(response).toMatchObject({
        result: { isError: true, content: [{ text: expect.stringContaining('cannot display') }] },
    });
    expect(JSON.stringify(response)).not.toContain('opaque-test-state');
    const rows = await fixture.harness
        .sql`select decision_id from google_approvals where connection_id=${connectionId}`;
    expect(rows).toHaveLength(prior.length);
});

test('revoking then restoring a Project grant invalidates an unused approval', async () => {
    await readCaptainHistory();
    const to = 'revoked@example.test';
    await invoke('send_message', to);
    const [row] = await fixture.harness
        .sql`select d.id from decisions d join google_approvals g on g.decision_id=d.id where g.connection_id=${connectionId} and d.status='open'`;
    await fixture.owner.trpc.decision.answer.mutate({
        serverId: fixture.serverId,
        nonce: crypto.randomUUID(),
        decisionId: row.id,
        answer: { kind: 'option', optionIndex: 1 },
    });
    await fixture.harness
        .sql`delete from project_mcp_connection_grants where connection_id=${connectionId}`;
    const count = calls.length;
    expect(await invoke('send_message', to)).toMatchObject({ code: 'MCP_DENIED' });
    expect(await invoke('read_attachment', to)).toMatchObject({ code: 'MCP_DENIED' });
    expect(calls).toHaveLength(count);
    await readCaptainHistory();
    await fixture.harness
        .sql`insert into project_mcp_connection_grants(server_id,project_id,connection_id)
        select server_id,home_project_id,${connectionId} from agents where id=${fixture.orbitAgentId}`;
    expect(await invoke('send_message', to)).toMatchObject({ result: { isError: true } });
    expect(calls.at(-1)).not.toHaveProperty('requestState');
});
