import { afterEach, expect, test } from 'bun:test';
import type { ShellToolInput, ToolOutcome } from '../run-context.ts';
import { drainCleanups, live } from '../runner-test-server.ts';
import { codexRig, eventsOf, inTurn, responds, runs, says } from './codex-stand-in.ts';

afterEach(drainCleanups);

const pixel =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function printed(text: string) {
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: false };
    return outcome;
}

test('thoughts, a tool call on the person’s Computer and each written text come out in order', async () => {
    const calls: { id: string; input: ShellToolInput }[] = [];
    const rig = await codexRig({
        answer: inTurn(
            () =>
                responds([
                    {
                        id: 'rs_1',
                        summary: [
                            { text: 'Look first.', type: 'summary_text' },
                            { text: 'Then answer.', type: 'summary_text' },
                        ],
                        type: 'reasoning',
                    },
                    {
                        content: [{ annotations: [], text: 'Checking.', type: 'output_text' }],
                        id: 'msg_1',
                        role: 'assistant',
                        status: 'completed',
                        type: 'message',
                    },
                    {
                        call_id: 'c_1',
                        id: 'ctc_1',
                        input: 'text((await tools.mcp__haus__shell({ command: ["ls"], workdir: "/repo" })).content[0].text)',
                        name: 'exec',
                        type: 'custom_tool_call',
                    },
                ]),
            () => says('msg_2', 'One file.', 200)
        ),
        tools: {
            shell(id, input) {
                calls.push({ id, input });
                return Promise.resolve(printed('README.md'));
            },
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'What is here?', signal: live() });
    const events = await eventsOf(turn.events);

    expect(calls.map(({ input }) => input)).toEqual([{ command: ['ls'], workdir: '/repo' }]);
    expect(events.map((event) => event.type)).toEqual([
        'reasoning-start',
        'reasoning-end',
        'text-delta',
        'text-end',
        'tool-call',
        'tool-result',
        'step-finish',
        'text-delta',
        'text-end',
        'step-finish',
        'turn-finish',
    ]);
    expect(events.filter((event) => event.type === 'tool-call')).toEqual([
        expect.objectContaining({ toolCallId: calls[0]?.id, toolName: 'shell' }),
    ]);
    expect(JSON.stringify(rig.openAi.requests[1]?.input.at(-1))).toContain('README.md');
    expect(events.at(-1)).toMatchObject({
        usage: { cacheReadTokens: 80, inputTokens: 300, outputTokens: 20 },
    });
});

test('an image a tool returns reaches the model as an image', async () => {
    const rig = await codexRig({
        answer: inTurn(
            () =>
                runs(
                    'c_1',
                    'image((await tools.mcp__haus__view_image({ path: "/repo/pixel.png" })).content[0])'
                ),
            () => says('msg_1', 'A pixel.')
        ),
        tools: {
            viewImage: () =>
                Promise.resolve({
                    content: [{ data: pixel, mimeType: 'image/png', type: 'image' }],
                    isError: false,
                }),
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Look.', signal: live() });
    await eventsOf(turn.events);

    expect(JSON.stringify(rig.openAi.requests[1]?.input.at(-1))).toContain(
        `"image_url":"data:image/png;base64,${pixel}`
    );
});

test('two tool calls from one script run at the same time', async () => {
    const started: string[] = [];
    const both = Promise.withResolvers<void>();
    const rig = await codexRig({
        answer: inTurn(
            () =>
                runs(
                    'c_1',
                    'await Promise.all(["one", "two"].map((name) => tools.mcp__haus__shell({ command: [name] })))'
                ),
            () => says('msg_1', 'Both.')
        ),
        tools: {
            async shell(_id, { command }) {
                started.push(...command);
                if (started.length === 2) {
                    both.resolve();
                }
                await both.promise;
                return printed('ran');
            },
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Run both.', signal: live() });

    expect((await eventsOf(turn.events)).at(-1)?.type).toBe('turn-finish');
    expect(started.toSorted()).toEqual(['one', 'two']);
});

test('ending a script cancels the tool it was waiting on, and the turn goes on', async () => {
    const cancelled = Promise.withResolvers<void>();
    const rig = await codexRig({
        answer: inTurn(
            () =>
                runs(
                    'c_1',
                    '// @exec: {"yield_time_ms": 1}\nawait tools.mcp__haus__shell({ command: ["build"] })'
                ),
            ({ input }) =>
                responds([
                    {
                        arguments: JSON.stringify({
                            cell_id: /cell ID (\S+)/u
                                .exec(JSON.stringify(input.at(-1)))?.[1]
                                ?.replace(/\W+.*$/u, ''),
                            terminate: true,
                        }),
                        call_id: 'c_2',
                        id: 'fc_2',
                        name: 'wait',
                        type: 'function_call',
                    },
                ]),
            () => says('msg_1', 'Ended it.')
        ),
        tools: {
            shell(_id, _input, signal) {
                const stopped = Promise.withResolvers<ToolOutcome>();
                signal.addEventListener('abort', () => {
                    cancelled.resolve();
                    stopped.reject(signal.reason);
                });
                return stopped.promise;
            },
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Build.', signal: live() });
    const events = eventsOf(turn.events);
    await cancelled.promise;

    expect((await events).at(-1)?.type).toBe('turn-finish');
    expect(JSON.stringify(rig.openAi.requests[2]?.input.at(-1))).toContain('terminated');
});

test('a message sent while a tool runs is delivered once the model gets it', async () => {
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<ToolOutcome>();
    const rig = await codexRig({
        answer: inTurn(
            () =>
                runs(
                    'c_1',
                    'text((await tools.mcp__haus__shell({ command: ["build"] })).content[0].text)'
                ),
            () => says('msg_1', 'Done.')
        ),
        tools: {
            shell() {
                started.resolve();
                return release.promise;
            },
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Build.', signal: live() });
    const events = eventsOf(turn.events);
    await started.promise;
    const steer = session.steer('Use blue.');
    release.resolve(printed('built'));

    expect(await steer).toEqual({ delivered: true });
    await events;
    expect(JSON.stringify(rig.openAi.requests[1]?.input)).toContain('Use blue.');
    expect(turn.unconsumedSteers()).toEqual([]);
    expect(await session.steer('Too late.')).toEqual({ delivered: false, reason: 'idle' });
});

test('Stop cancels the running tool, hands back the message the model never saw, and posts no cut-off text', async () => {
    const started = Promise.withResolvers<AbortSignal>();
    const rig = await codexRig({
        answer: inTurn(() =>
            runs(
                'c_1',
                'text((await tools.mcp__haus__shell({ command: ["build"] })).content[0].text)'
            )
        ),
        tools: {
            shell(_id, _input, signal) {
                started.resolve(signal);
                const stopped = Promise.withResolvers<ToolOutcome>();
                signal.addEventListener('abort', () => stopped.reject(signal.reason));
                return stopped.promise;
            },
        },
    });
    const session = await rig.open();
    const stop = new AbortController();
    const turn = await session.startTurn({ prompt: 'Build.', signal: stop.signal });
    const events = eventsOf(turn.events);
    const toolSignal = await started.promise;
    const steer = session.steer('Use blue.');
    stop.abort();

    expect((await events).at(-1)).toEqual({ type: 'abort' });
    expect((await events).map((event) => event.type)).not.toContain('text-end');
    expect(toolSignal.aborted).toBe(true);
    expect(await steer).toEqual({ delivered: false, reason: 'idle' });
    expect(turn.unconsumedSteers()).toEqual(['Use blue.']);
});

test('a Codex process that dies mid-turn ends the turn with an error', async () => {
    const rig = await codexRig({
        answer: inTurn(() =>
            runs(
                'c_1',
                'text((await tools.mcp__haus__shell({ command: ["build"] })).content[0].text)'
            )
        ),
        tools: {
            async shell() {
                await rig.harness.close();
                return printed('built');
            },
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Build.', signal: live() });

    expect((await eventsOf(turn.events)).at(-1)?.type).toBe('error');
});
