import { afterEach, expect, setSystemTime, test } from 'bun:test';
import type { RunnerModelConnection } from '@haus/api';
import type { IdleCompactionResult } from '../idle-compaction/idle-compaction.ts';
import { drainCleanups, live } from '../runner-test-server.ts';
import { classifyFailure } from '../turn/turn-failure.ts';
import { apiKeyConnection, chatGptConnection } from './codex-connections.fixture.ts';
import {
    calls,
    captainPolicy,
    codexRig,
    eventsOf,
    failsWith,
    inTurn,
    responds,
    says,
} from './codex-stand-in.ts';

afterEach(async () => {
    setSystemTime();
    await drainCleanups();
});

const signIns: [string, RunnerModelConnection][] = [
    ['a ChatGPT sign-in', chatGptConnection('first')],
    ['an API key', apiKeyConnection('sk-proj-test-0123456789abcdef')],
];

test.each(signIns)(
    'with %s, a full context is compacted by OpenAI’s server and the turn goes on from what it returns',
    async (_name, connection) => {
        const rig = await codexRig({
            answer: inTurn(
                () => calls('c_1', 'shell', { command: ['read'] }, 60_000),
                () =>
                    responds([
                        { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                    ]),
                () => says('msg_1', 'Done.')
            ),
            connection,
            settings: { compactAtTokens: 50_000 },
            tools: { shell: () => Promise.resolve(read) },
        });
        const session = await rig.open();
        const turn = await session.startTurn({ prompt: 'Read a lot.', signal: live() });
        const events = await eventsOf(turn.events);

        const [, compacting, after] = rig.openAi.requests;
        expect(compacting?.input.at(-1)).toMatchObject({ type: 'compaction_trigger' });
        expect(after?.input).toContainEqual(
            expect.objectContaining({ encrypted_content: 'made-by-openai', type: 'compaction' })
        );
        const [begun, done] = events.filter(
            (event) => 'toolName' in event && event.toolName === 'compaction'
        );
        expect(begun?.type).toBe('tool-call');
        expect(done).toMatchObject({
            output: { tokensAfter: expect.any(Number), tokensBefore: 60_010 },
            type: 'tool-result',
        });
        expect(
            events.flatMap((event) => (event.type === 'step-finish' ? [event.contextTokens] : []))
        ).toEqual([60_000, 100]);
        expect(events.at(-1)).toMatchObject({
            type: 'turn-finish',
            usage: { inputTokens: 60_100, outputTokens: 20, totalTokens: 60_120 },
        });
    }
);

test('an idle Captain is compacted once its prompt cache is about to expire, and goes on from the result', async () => {
    const answered = Date.now() - 54 * 60_000;
    setSystemTime(new Date(answered));
    const reported = Promise.withResolvers<IdleCompactionResult>();
    const rig = await codexRig({
        answer: inTurn(
            () => says('msg_1', 'Read it all.', 210_000),
            () =>
                responds([
                    { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                ]),
            () => says('msg_2', 'Still here.')
        ),
        hooks: {
            report(_agentId, _thread, result) {
                reported.resolve(result);
                return Promise.resolve();
            },
        },
    });
    rig.harness.setIdleCompaction(true);
    const session = await rig.open(undefined, { policy: captainPolicy });
    const turn = await session.startTurn({ prompt: 'Read a lot.', signal: live() });
    await eventsOf(turn.events);
    setSystemTime();
    const sessionId = await session.detach();

    const result = await reported.promise;
    expect(result.tokensBefore).toBe(210_000);
    expect(result.tokensAfter).toBeLessThan(20_000);

    const woken = await rig.open(sessionId, { policy: captainPolicy });
    const next = await woken.startTurn({ prompt: 'Hello again.', signal: live() });
    expect((await eventsOf(next.events)).at(-1)?.type).toBe('turn-finish');
    const last = JSON.stringify(rig.openAi.requests.at(-1)?.input);
    expect(last.includes('made-by-openai')).toBe(true);
});

test('a message that arrives while an idle Captain is being compacted waits, and is answered from the result', async () => {
    setSystemTime(new Date(Date.now() - 54 * 60_000));
    const begun = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const rig = await codexRig({
        answer: inTurn(
            () => says('msg_1', 'Read it all.', 210_000),
            async () => {
                begun.resolve();
                await finish.promise;
                return compacted();
            },
            () => says('msg_2', 'Still here.')
        ),
    });
    rig.harness.setIdleCompaction(true);
    const session = await rig.open(undefined, { policy: captainPolicy });
    const turn = await session.startTurn({ prompt: 'Read a lot.', signal: live() });
    await eventsOf(turn.events);
    setSystemTime();
    const sessionId = await session.detach();
    await begun.promise;

    const woken = await rig.harness.factory(rig.launch({ policy: captainPolicy })).openSession({
        onCompactionWait: finish.resolve,
        resumeFrom: sessionId,
        sessionId: 'agt_1-1',
    });
    const next = await woken.startTurn({ prompt: 'Hello again.', signal: live() });
    expect((await eventsOf(next.events)).at(-1)?.type).toBe('turn-finish');
    const last = JSON.stringify(rig.openAi.requests.at(-1)?.input);
    expect(last).toContain('made-by-openai');
    expect(last).toContain('Hello again.');
    expect(rig.openAi.requests).toHaveLength(3);
});

const read = { content: [{ text: 'read', type: 'text' as const }], isError: false };

const compacted = () =>
    responds([{ encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' }]);

test('a conversation too long for the model is compacted, and the same message is answered', async () => {
    const rig = await codexRig({
        answer: inTurn(failsWith('context_length_exceeded'), compacted, () =>
            says('msg_1', 'It is a heron.')
        ),
    });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const turn = await session.startTurn({
        context: {
            changes: '',
            current: { memory: 'Ada likes herons.', rules: null },
        },
        prompt: 'Which bird is it?',
        signal: live(),
    });
    const events = await eventsOf(turn.events);

    const answered = rig.openAi.requests[2]?.input;
    expect(answered).toContainEqual(expect.objectContaining({ type: 'compaction' }));
    expect(JSON.stringify(answered).split('Which bird is it?')).toHaveLength(2);
    expect(JSON.stringify(answered).split('Ada likes herons.')).toHaveLength(2);
    expect(events.map((event) => event.type)).toEqual([
        'tool-call',
        'tool-result',
        'text-delta',
        'text-end',
        'step-finish',
        'turn-finish',
    ]);
});

test('a conversation still too long after compacting fails once, as too long', async () => {
    const rig = await codexRig({
        answer: ({ input }) =>
            input.at(-1)?.type === 'compaction_trigger'
                ? compacted()
                : failsWith('context_length_exceeded')(),
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Which bird is it?', signal: live() });
    const failed = (await eventsOf(turn.events)).at(-1);

    expect(failed?.type === 'error' && classifyFailure(failed.error)).toEqual({
        failureCode: 'context-too-large',
        failureKind: 'input',
    });
    expect(rig.openAi.requests).toHaveLength(3);
});
