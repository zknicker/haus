import { afterEach, expect, setSystemTime, test } from 'bun:test';
import type { IdleCompactionResult } from '../idle-compaction/idle-compaction.ts';
import { drainCleanups } from '../runner-test-server.ts';
import {
    antigravityRig,
    ask,
    captainPolicy,
    conversationOf,
    inTurn,
    says,
    textsOf,
} from './antigravity-stand-in.ts';

afterEach(async () => {
    setSystemTime();
    await drainCleanups();
});

test('an idle Captain is compacted once its prompt cache is about to expire, and goes on from the result', async () => {
    setSystemTime(new Date(Date.now() - 54 * 60_000));
    const reported = Promise.withResolvers<IdleCompactionResult>();
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Read it all.', 210_000),
            () => says('SUMMARY OF IT ALL', 210_100),
            () => says('Still here.')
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
    await ask(session, 'Read a lot.');
    setSystemTime();
    const sessionId = await session.detach();

    expect(await reported.promise).toMatchObject({
        tokensAfter: null,
        tokensBefore: 210_010,
        usage: { inputTokens: 210_100 },
    });
    const woken = await rig.open(sessionId, { policy: captainPolicy });
    const events = await ask(woken, 'Hello again.');
    expect(events.at(-1)?.type).toBe('turn-finish');
    expect(events.some((event) => 'toolName' in event)).toBe(false);
    expect(conversationOf(rig.gemini.requests.at(-1))).toContain('SUMMARY OF IT ALL');
    expect(rig.gemini.requests).toHaveLength(3);
});

test('a Captain that is compacting keeps its process, and a waiting Task gets it afterwards', async () => {
    setSystemTime(new Date(Date.now() - 54 * 60_000));
    const compacting = Promise.withResolvers<void>();
    const finish = Promise.withResolvers<void>();
    const compactions: (number | null)[] = [];
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Read it all.', 210_000),
            async () => {
                compacting.resolve();
                await finish.promise;
                return says('SUMMARY OF IT ALL', 210_100);
            }
        ),
        hooks: {
            report(_agentId, _thread, { tokensBefore }) {
                compactions.push(tokensBefore);
            },
        },
        maxAntigravity: 1,
    });
    rig.harness.setIdleCompaction(true);
    const session = await rig.open(undefined, { policy: captainPolicy });
    await ask(session, 'Read a lot.');
    setSystemTime();
    await session.detach();
    await compacting.promise;

    const waiting = rig.open(undefined, { agentId: 'agt_2' });
    finish.resolve();
    expect((await ask(await waiting, 'Hello.')).at(-1)?.type).toBe('turn-finish');
    expect(compactions).toEqual([210_010]);
    expect(rig.harness.inUse).toBe(1);
});

test('what people wrote before an idle compaction comes back word for word once, even after a restart', async () => {
    setSystemTime(new Date(Date.now() - 54 * 60_000));
    const reported = Promise.withResolvers<IdleCompactionResult>();
    const long = `${'Visit notes. '.repeat(1000)}Shop 600 opens at noon.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Noted.', 210_000),
            () => says('SUMMARY OF IT ALL', 210_100),
            () => says('Hello.')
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
    await ask(session, long);
    setSystemTime();
    const sessionId = await session.detach();
    await reported.promise;
    const stopped = await (await rig.open(sessionId, { policy: captainPolicy })).stop();

    const resumed = await rig.open(stopped, { policy: captainPolicy });
    await ask(resumed, 'When does shop 600 open?');
    await ask(resumed, 'Thanks.');
    const texts = textsOf(rig.gemini.requests.at(-1)).filter((text) => text.includes('Shop 600 '));
    expect(texts.map((text) => text.includes(long))).toEqual([true]);
});
