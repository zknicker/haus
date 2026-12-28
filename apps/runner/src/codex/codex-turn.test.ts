import { afterEach, expect, test } from 'bun:test';
import type { ShellToolInput, ToolOutcome } from '../run-context.ts';
import { drainCleanups, live } from '../runner-test-server.ts';
import { calls, codexRig, eventsOf, inTurn, responds, says, toolCall } from './codex-stand-in.ts';

afterEach(drainCleanups);

const pixel =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

function printed(text: string) {
    const outcome: ToolOutcome = { content: [{ text, type: 'text' }], isError: false };
    return outcome;
}

test('thoughts, a tool call on the person’s Computer and each written text come out in order', async () => {
    const ran: { id: string; input: ShellToolInput }[] = [];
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
                    toolCall('c_1', 'shell', { command: ['ls'], workdir: '/repo' }),
                ]),
            () => says('msg_2', 'One file.', 200)
        ),
        tools: {
            shell(id, input) {
                ran.push({ id, input });
                return Promise.resolve(printed('README.md'));
            },
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'What is here?', signal: live() });
    const events = await eventsOf(turn.events);

    expect(ran).toEqual([{ id: 'c_1', input: { command: ['ls'], workdir: '/repo' } }]);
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
        expect.objectContaining({ toolCallId: 'c_1', toolName: 'shell' }),
    ]);
    expect(JSON.stringify(rig.openAi.requests[1]?.input.at(-1))).toContain('README.md');
    expect(events.at(-1)).toMatchObject({
        usage: { cacheReadTokens: 80, inputTokens: 300, outputTokens: 20 },
    });
});

test('an image a tool returns reaches the model as an image, beside its text', async () => {
    const rig = await codexRig({
        answer: inTurn(
            () => calls('c_1', 'view_image', { path: '/repo/pixel.png' }),
            () => says('msg_1', 'A pixel.')
        ),
        tools: {
            viewImage: () =>
                Promise.resolve({
                    content: [
                        { text: 'pixel.png, 1 by 1', type: 'text' },
                        { data: pixel, mimeType: 'image/png', type: 'image' },
                    ],
                    isError: false,
                }),
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Look.', signal: live() });
    await eventsOf(turn.events);

    const seen = JSON.stringify(rig.openAi.requests[1]?.input.at(-1));
    expect(seen).toContain('pixel.png, 1 by 1');
    expect(seen).toContain(`"image_url":"data:image/png;base64,${pixel}`);
});

test('two commands asked for together run together, and one that fails leaves the other alone', async () => {
    const started = new Set<string>();
    const bothStarted = Promise.withResolvers<void>();
    const rig = await codexRig({
        answer: inTurn(
            () =>
                responds([
                    toolCall('c_1', 'shell', { command: ['tests'] }),
                    toolCall('c_2', 'shell', { command: ['lint'] }),
                ]),
            () => says('msg_1', 'Tests fail.')
        ),
        tools: {
            async shell(id, { command }) {
                started.add(id);
                if (started.size === 2) {
                    bothStarted.resolve();
                }
                await bothStarted.promise;
                return command[0] === 'tests'
                    ? { content: [{ text: '3 failed', type: 'text' }], isError: true }
                    : printed('lint is clean');
            },
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Check it.', signal: live() });
    await eventsOf(turn.events);

    const seen = JSON.stringify(rig.openAi.requests[1]?.input.slice(-2));
    expect(seen).toContain('3 failed');
    expect(seen).toContain('lint is clean');
});

test('the model gets all of the longest output a Computer returns', async () => {
    const long = `${'a'.repeat(25_000)}MIDDLE${'b'.repeat(25_000)}`;
    const rig = await codexRig({
        answer: inTurn(
            () => calls('c_1', 'shell', { command: ['cat', 'big.log'] }),
            () => says('msg_1', 'Read.')
        ),
        tools: { shell: () => Promise.resolve(printed(long)) },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Read it.', signal: live() });
    await eventsOf(turn.events);

    expect(JSON.stringify(rig.openAi.requests[1]?.input)).toContain(long);
});

test('half an emoji in a message or a tool result still gets an answer', async () => {
    const half = 'Waves 🌊'.slice(0, -1);
    const rig = await codexRig({
        answer: inTurn(
            () => calls('c_1', 'shell', { command: ['ls'] }),
            () => says('msg_1', 'Done.')
        ),
        tools: { shell: () => Promise.resolve(printed(half)) },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: half, signal: live() });

    expect((await eventsOf(turn.events)).at(-1)?.type).toBe('turn-finish');
    const [asked, told] = rig.openAi.requests;
    expect(JSON.stringify(asked?.input)).toContain('Waves \ufffd');
    expect(JSON.stringify(told?.input.at(-1))).toContain('Waves \ufffd');
});

test('a message sent while a tool runs is delivered once the model gets it', async () => {
    const started = Promise.withResolvers<void>();
    const release = Promise.withResolvers<ToolOutcome>();
    const rig = await codexRig({
        answer: inTurn(
            () => calls('c_1', 'shell', { command: ['build'] }),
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
        answer: inTurn(() => calls('c_1', 'shell', { command: ['build'] })),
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

test('after a cut turn, only Haus says why it ended', async () => {
    const started = Promise.withResolvers<void>();
    const rig = await codexRig({
        answer: inTurn(
            () => calls('c_1', 'shell', { command: ['build'] }),
            () => says('msg_1', 'Back.')
        ),
        tools: {
            shell(_id, _input, signal) {
                started.resolve();
                const stopped = Promise.withResolvers<ToolOutcome>();
                signal.addEventListener('abort', () => stopped.reject(signal.reason));
                return stopped.promise;
            },
        },
    });
    const cut = new AbortController();
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Build.', signal: cut.signal });
    const events = eventsOf(turn.events);
    await started.promise;
    cut.abort();
    await events;
    const resumed = await rig.open(await session.detach());
    const next = await resumed.startTurn({ prompt: 'Haus updated.', signal: live() });
    await eventsOf(next.events);

    const seen = JSON.stringify(rig.openAi.requests.at(-1)?.input);
    expect(seen).toContain('Haus updated.');
    expect(seen).not.toContain('on purpose');
});

test('a Codex process that dies mid-turn ends the turn with an error', async () => {
    const rig = await codexRig({
        answer: inTurn(() => calls('c_1', 'shell', { command: ['build'] })),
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

test('a turn on the default effort reasons at medium, and a chosen effort is sent as it is', async () => {
    const rig = await codexRig({ answer: () => says('msg_1', 'Done.') });
    const effortOf = async (reasoningEffort: 'default' | 'high') => {
        const session = await rig.open(undefined, { reasoningEffort });
        const turn = await session.startTurn({ prompt: 'Go.', signal: live() });
        await eventsOf(turn.events);
        await session.destroy();
        const request = rig.openAi.requests.at(-1);
        const updated = request?.input.findLast(({ type }) => type === 'configuration_update');
        return updated?.reasoning ?? request?.body.reasoning;
    };

    expect(await effortOf('default')).toMatchObject({ effort: 'medium' });
    expect(await effortOf('high')).toMatchObject({ effort: 'high' });
});
