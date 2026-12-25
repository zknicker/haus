import { afterEach, expect, setSystemTime, test } from 'bun:test';
import type { RunnerModelConnection } from '@haus/api';
import type { IdleCompactionResult } from '../idle-compaction/idle-compaction.ts';
import { drainCleanups, live } from '../runner-test-server.ts';
import {
    apiKeyConnection,
    captainPolicy,
    chatGptConnection,
    codexRig,
    eventsOf,
    inTurn,
    responds,
    runs,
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
                () => runs('c_1', 'text("read")', 60_000),
                () =>
                    responds([
                        { encrypted_content: 'made-by-openai', id: 'cmp_1', type: 'compaction' },
                    ]),
                () => says('msg_1', 'Done.')
            ),
            connection,
            settings: { compactAtTokens: 50_000 },
        });
        const session = await rig.open();
        const turn = await session.startTurn({ prompt: 'Read a lot.', signal: live() });
        const events = await eventsOf(turn.events);

        const [, compacting, after] = rig.openAi.requests;
        expect(compacting?.input.at(-1)).toMatchObject({ type: 'compaction_trigger' });
        expect(after?.input).toContainEqual(
            expect.objectContaining({ encrypted_content: 'made-by-openai', type: 'compaction' })
        );
        expect(
            events
                .filter((event) => 'toolName' in event && event.toolName === 'compaction')
                .map((event) => event.type)
        ).toEqual(['tool-call', 'tool-result']);
        expect(events.at(-1)?.type).toBe('turn-finish');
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
