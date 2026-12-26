import { afterEach, expect, test } from 'bun:test';
import { drainCleanups } from '../runner-test-server.ts';
import {
    antigravityRig,
    ask,
    calls,
    conversationOf,
    eventsOf,
    hausCall,
    inTurn,
    ran,
    responds,
    says,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

test('a turn reports its thoughts, tools, texts and token counts in the order they happened', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () =>
                responds([
                    { text: 'I should look.', thought: true },
                    { text: 'Looking.' },
                    hausCall('bash', { command: 'ls' }),
                ]),
            () => says('Two files.', 300)
        ),
        tools: { bash: () => ran('a\nb') },
    });
    const session = await rig.open();
    const events = await ask(session, 'What is here?');

    expect(events.map(({ type }) => type).filter((type) => type !== 'step-finish')).toEqual([
        'reasoning-start',
        'reasoning-delta',
        'reasoning-end',
        'text-delta',
        'text-end',
        'tool-call',
        'tool-result',
        'text-delta',
        'text-end',
        'turn-finish',
    ]);
    expect(events.find(({ type }) => type === 'tool-call')).toMatchObject({
        input: { command: 'ls' },
        toolName: 'bash',
    });
    expect(events.at(-1)).toMatchObject({
        usage: {
            cacheReadTokens: 80,
            cacheWriteTokens: 0,
            inputTokens: 400,
            outputTokens: 20,
            totalTokens: 420,
        },
    });
    expect(await session.contextUsage()).toMatchObject({
        compactAtTokens: 256_000,
        contextWindow: 1_048_576,
    });
});

test('a message steered in while a command runs reaches the model before its next step, once', async () => {
    const running = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'sleep' }),
            () => says('Changed course.')
        ),
        tools: {
            async bash() {
                running.resolve();
                await finish.promise;
                return ran('slept');
            },
        },
    });
    const session = await rig.open();
    expect(session.steersDuringCalls).toBe(true);
    const turn = await session.startTurn({
        prompt: 'Sleep, then write A.',
        signal: new AbortController().signal,
    });
    const events = eventsOf(turn.events);
    await running.promise;
    expect(await session.steer('Write B instead.')).toEqual({ delivered: true });
    finish.resolve();
    const seen = await events;

    expect(rig.gemini.requests).toHaveLength(2);
    expect(conversationOf(rig.gemini.requests[1])).toContain('Write B instead.');
    expect(seen.filter(({ type }) => type === 'text-delta')).toHaveLength(1);
    expect(seen.at(-1)).toMatchObject({ type: 'turn-finish', usage: { inputTokens: 200 } });
    expect(turn.unconsumedSteers()).toEqual([]);
    expect(await session.steer('Too late.')).toEqual({ delivered: false, reason: 'idle' });
});

test('Stop during a command ends the turn and the command, and the session goes on', async () => {
    const running = Promise.withResolvers<AbortSignal>();
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'sleep' }),
            () => says('Still here.')
        ),
        tools: {
            bash(_id, _input, signal) {
                running.resolve(signal);
                return new Promise((_resolve, reject) => {
                    signal.addEventListener('abort', () => reject(new Error('stopped')));
                });
            },
        },
    });
    const session = await rig.open();
    const stop = new AbortController();
    const turn = await session.startTurn({ prompt: 'Sleep.', signal: stop.signal });
    const events = eventsOf(turn.events);
    const commandSignal = await running.promise;
    stop.abort();

    expect((await events).at(-1)?.type).toBe('abort');
    expect(commandSignal.aborted).toBe(true);
    const next = await rig.open(await session.detach());
    expect((await ask(next, 'Hello?')).at(-1)?.type).toBe('turn-finish');
    expect(rig.harness.inUse).toBe(1);
});

test('a long tool result reaches Gemini with its middle cut by Haus, and stays whole in the Task', async () => {
    const output = `START ${'é'.repeat(20_000)} END`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'cat long.txt' }),
            () => says('Done.')
        ),
        tools: { bash: () => ran(output) },
    });
    const events = await ask(await rig.open(), 'Read it.');
    const read = conversationOf(rig.gemini.requests.at(-1));
    expect(read).toContain('START é');
    expect(read).toContain('é END');
    expect(read).toContain('30,210 bytes left out here.');
    expect(read).not.toContain('You can find the full output');
    expect(JSON.stringify(events).includes(output)).toBe(true);
});

test('a web search shows with its query, and only where the connection allows it', async () => {
    const searches = () =>
        responds([
            {
                functionCall: {
                    args: { query: 'haus release day' },
                    name: 'search_web',
                },
            },
        ]);
    const rig = await antigravityRig({
        answer: inTurn(searches, () => says('Tuesdays.')),
        webSearch: true,
    });
    const events = await ask(await rig.open(), 'When does Haus ship?');

    expect(events.filter((event) => 'toolName' in event)).toEqual([
        {
            input: { query: 'haus release day' },
            nativeName: 'web_search',
            providerExecuted: true,
            toolCallId: expect.any(String),
            toolName: 'webSearch',
            type: 'tool-call',
        },
        {
            nativeName: 'web_search',
            output: { query: 'haus release day' },
            providerExecuted: true,
            toolCallId: expect.any(String),
            toolName: 'webSearch',
            type: 'tool-result',
        },
    ]);
    expect(conversationOf(rig.gemini.requests[1])).toContain('Haus ships on Tuesdays.');
});
