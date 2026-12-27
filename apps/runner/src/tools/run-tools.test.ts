import { afterEach, describe, expect, test } from 'bun:test';
import { openDispatchLedger } from '../dispatch/ledger.ts';
import { drainCleanups, live, runCredential, startedRun } from '../runner-test-server.ts';

afterEach(drainCleanups);

describe('run tools', () => {
    test('a send whose dispatch outcome the Server lost is reported unknown and counted as output', async () => {
        const { run, runner } = await startedRun({
            '/api/agent/messages/send': () =>
                Response.json(
                    {
                        code: 'DISPATCH_OUTCOME_UNKNOWN',
                        message: 'The first attempt never finished.',
                    },
                    { status: 409 }
                ),
        });

        const sent = await run.tools.bash(
            'toolu_1',
            { command: "haus message send --target '#all' <<< 'ship it'" },
            live()
        );

        expect(sent).toEqual({
            content: [
                {
                    text: 'Error: This request may or may not have taken effect.\nCode: DISPATCH_OUTCOME_UNKNOWN\nNext action: Check its effects before running it again.\nExit code: 1',
                    type: 'text',
                },
            ],
            isError: true,
        });
        expect(await run.tools.settle()).toEqual({
            sendCount: 1,
            sends: [],
            servedAutomationIds: [],
            visibleMessages: [],
        });
        expect(
            await openDispatchLedger(runner.dataDir).read('agt_1', {
                runId: 'run_1',
                seq: 0,
                toolCallId: 'toolu_1',
            })
        ).toMatchObject({ kind: 'agent-api', outcome: 'unknown', state: 'finished' });
    });

    test('a channel started with a message counts as a send, and a taken name does not', async () => {
        const channel = { archived: false, member: true, members: ['agt'], name: 'retries' };
        const message = {
            attachments: [],
            author: { id: 'agt_1', kind: 'agent', label: null, metadata: {} },
            body_kind: 'text',
            chat_id: 'cht_retries',
            content: 'Why twice?',
            created_at: '2026-12-26T12:00:00.000Z',
            deleted_at: null,
            delivery_id: null,
            id: 'msg_first',
            metadata: {},
            nonce: null,
            role: 'assistant',
            sender: { description: null, handle: 'agt', type: 'agent' },
            sequence: 1,
        };
        const { run } = await startedRun({
            '/api/agent/channels': (body) =>
                Response.json(
                    (body as { name: string }).name === 'retries'
                        ? { channel, message, state: 'sent' }
                        : { channel, state: 'exists' }
                ),
        });

        const started = await run.tools.bash(
            'toolu_started',
            { command: "haus channel create retries --with @sentry <<< 'Why twice?'" },
            live()
        );
        const taken = await run.tools.bash(
            'toolu_taken',
            { command: "haus channel create taken <<< 'Hello'" },
            live()
        );

        expect([started.isError, taken.isError]).toEqual([false, false]);
        expect(await run.tools.settle()).toMatchObject({
            sendCount: 1,
            sends: [{ chatId: 'cht_retries', done: false }],
        });
    });

    test('a haus flag naming a machine path reads it through a file-read invocation first', async () => {
        const { run, server } = await startedRun();

        const upload = run.tools.bash(
            'toolu_2',
            { command: 'haus attachment upload --path ./chart.png' },
            live()
        );

        expect(await server.frame('invocation-request')).toEqual({
            agentId: 'agt_1',
            operation: { kind: 'file-read', maxBytes: 268_435_456, path: './chart.png' },
            runId: 'run_1',
            seq: 0,
            sessionGeneration: 1,
            timeoutMs: 120_000,
            toolCallId: 'toolu_2',
            type: 'invocation-request',
        });
        server.answer({ outcome: 'offline', runId: 'run_1', seq: 0, toolCallId: 'toolu_2' });
        expect(await upload).toEqual({
            content: [
                {
                    text: 'The machine is offline. Nothing ran. `haus` and `execute` still work.',
                    type: 'text',
                },
            ],
            invocation: 'offline',
            isError: true,
        });
        expect(server.requests).toEqual([]);
    });

    test('a relative path in a haus flag is read from the workdir its shell call names', async () => {
        const { run, server } = await startedRun();
        const upload = run.tools.shell(
            'toolu_workdir',
            {
                command: ['bash', '-lc', 'haus attachment upload --path README.md'],
                workdir: 'packages/app',
            },
            live()
        );
        expect(await server.frame('invocation-request')).toMatchObject({
            operation: { kind: 'file-read', path: 'packages/app/README.md' },
        });
        server.answer({ outcome: 'offline', runId: 'run_1', seq: 0, toolCallId: 'toolu_workdir' });
        await upload;
    });

    test('browser and desktop run as top-level tools and relay invocations directly to the machine', async () => {
        const { run, server } = await startedRun();
        const refusal =
            'Computer use is off on Studio. A person can turn on Computer use allowed in Settings → Devices → Studio.';

        const browsed = run.tools.browser('toolu_3', { args: ['snapshot', '-i'] }, live());
        expect(await server.frame('invocation-request')).toEqual({
            agentId: 'agt_1',
            operation: { args: ['snapshot', '-i'], kind: 'browser' },
            runId: 'run_1',
            seq: 0,
            sessionGeneration: 1,
            timeoutMs: 120_000,
            toolCallId: 'toolu_3',
            type: 'invocation-request',
        });
        server.answer({ outcome: 'offline', runId: 'run_1', seq: 0, toolCallId: 'toolu_3' });
        expect(await browsed).toEqual({
            content: [
                {
                    text: 'The machine is offline. Nothing ran. `haus` and `execute` still work.',
                    type: 'text',
                },
            ],
            invocation: 'offline',
            isError: true,
        });

        const clicked = run.tools.desktop('toolu_4', { args: ['click', '@s1:e8'] }, live());
        expect(await server.frame('invocation-request')).toEqual({
            agentId: 'agt_1',
            operation: { args: ['click', '@s1:e8'], kind: 'desktop' },
            runId: 'run_1',
            seq: 0,
            sessionGeneration: 1,
            timeoutMs: 120_000,
            toolCallId: 'toolu_4',
            type: 'invocation-request',
        });
        server.answer({
            outcome: 'failed',
            output: { kind: 'text', text: refusal },
            runId: 'run_1',
            seq: 0,
            toolCallId: 'toolu_4',
        });
        expect(await clicked).toEqual({
            content: [{ text: refusal, type: 'text' }],
            invocation: 'failed',
            isError: true,
        });
    });

    test('a browser or desktop handoff waits for the person for up to ten minutes', async () => {
        const { run, server } = await startedRun();
        for (const kind of ['browser', 'desktop'] as const) {
            const toolCallId = 'handoff_' + kind;
            const result = run.tools[kind](toolCallId, { args: ['handoff'] }, live());
            expect(await server.frame('invocation-request')).toMatchObject({
                operation: { kind, args: ['handoff'] },
                toolCallId,
                timeoutMs: 600_000,
            });
            server.answer({ outcome: 'offline', runId: 'run_1', seq: 0, toolCallId });
            await result;
        }
    });
    test('execute keys MCP calls and directs browser/desktop callers to the top-level tools', async () => {
        const { run, server } = await startedRun({
            '/api/agent/mcp/invoke': () =>
                Response.json({ result: { content: [], isError: false } }),
            '/api/agent/mcp/tools': () => Response.json({ tools: [], total: 0 }),
        });

        const result = await run.tools.execute(
            'toolu_5',
            {
                code: [
                    'const found = await tools.search({ query: "linear" });',
                    'const redirected = await tools.call({ name: "browser", args: { args: ["snapshot", "-i"] } });',
                    'const called = await tools.call({ name: "linear_search", args: { q: "bug" } });',
                    'return { called, found: found.tools.map((tool) => tool.name), redirected, total: found.total };',
                ].join('\n'),
            },
            live()
        );

        expect(
            JSON.parse(result.content[0]?.type === 'text' ? result.content[0].text : '')
        ).toEqual({
            logs: [],
            result: {
                called: { content: [], isError: false },
                found: [],
                redirected: {
                    error: {
                        code: 'USE_TOP_LEVEL_TOOL',
                        message:
                            '`browser` is a top-level tool. Call `browser` directly with `{ args, computer? }` instead of `execute`.',
                    },
                },
                total: 0,
            },
        });
        expect(server.requests).toEqual([
            {
                authorization: `Bearer ${runCredential}`,
                body: null,
                dispatchId: null,
                method: 'GET',
                path: '/api/agent/mcp/tools?query=linear',
            },
            {
                authorization: `Bearer ${runCredential}`,
                body: { args: { q: 'bug' }, toolName: 'linear_search' },
                dispatchId: 'run_1:toolu_5:0',
                method: 'POST',
                path: '/api/agent/mcp/invoke',
            },
        ]);
    });

    test('execute reports the expected tools.call envelope and validation detail on invalid arguments', async () => {
        const { run } = await startedRun();

        const result = await run.tools.execute(
            'toolu_6',
            {
                code: 'return await tools.call({ name: "linear_search", arguments: { q: "bug" } });',
            },
            live()
        );

        expect(
            JSON.parse(result.content[0]?.type === 'text' ? result.content[0].text : '')
        ).toMatchObject({
            result: {
                error: {
                    code: 'INVALID_ARGUMENTS',
                    message: expect.stringContaining('Expected tools.call({ name, args }).'),
                },
            },
        });
    });
});
