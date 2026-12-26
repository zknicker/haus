import { afterEach, expect, setSystemTime, test } from 'bun:test';
import type { IdleCompactionResult } from '../idle-compaction/idle-compaction.ts';
import { drainCleanups } from '../runner-test-server.ts';
import {
    antigravityRig,
    ask,
    calls,
    captainPolicy,
    conversationOf,
    inTurn,
    ran,
    says,
    systemPromptOf,
} from './antigravity-stand-in.ts';

afterEach(async () => {
    setSystemTime();
    await drainCleanups();
});

test('a full context is compacted by Antigravity, shows as one, and keeps the prompt, rules and memory', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'read' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => calls('bash', { command: 'again' }, 2000),
            () => says('Done.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('read') },
    });
    const session = await rig.open();
    const events = await ask(session, 'Read a lot.', {
        context: {
            changes: 'RULE: be kind.',
            current: { memory: 'Ada likes herons.', rules: 'RULE: be kind.' },
        },
    });

    const [, compacting, after, restated] = rig.gemini.requests;
    expect(conversationOf(compacting)).toContain('summary');
    expect(conversationOf(after)).toContain('SUMMARY OF IT ALL');
    expect(systemPromptOf(after)).toContain('You are a Haus Task.');
    expect(conversationOf(restated)).toContain('RULE: be kind.');
    expect(conversationOf(restated)).toContain('Ada likes herons.');
    const [begun, done, ...others] = events.filter(
        (event) => 'toolName' in event && event.toolName === 'compaction'
    );
    expect(begun?.type).toBe('tool-call');
    expect(done).toMatchObject({
        output: { tokensAfter: 2010, tokensBefore: 60_510 },
        type: 'tool-result',
    });
    expect(others).toEqual([]);
    expect(events.at(-1)?.type).toBe('turn-finish');
    expect(await session.contextUsage()).toMatchObject({ compactAtTokens: 50_000 });
});

test('a turn that ends on a summary which cut its message carries on with the whole message', async () => {
    const long = `${'Visit notes. '.repeat(1000)}Then run the second command.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'first' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('What would you like to do?', 2000),
            () => calls('bash', { command: 'second' }, 5000),
            () => says('Both ran.', 5100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('ok') },
    });
    const events = await ask(await rig.open(), long);
    expect(conversationOf(rig.gemini.requests[2]).includes('second command')).toBe(false);
    expect(conversationOf(rig.gemini.requests[3]).includes(long)).toBe(true);
    expect(rig.gemini.requests).toHaveLength(5);
    expect(events.filter(({ type }) => type === 'turn-finish')).toHaveLength(1);
    expect(events.at(-1)?.type).toBe('turn-finish');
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
    const texts = rig.gemini.requests
        .at(-1)
        ?.body.contents.flatMap(({ parts }) => parts.map(({ text }) => text ?? ''))
        .filter((text) => text.includes('Shop 600 '));
    expect(texts?.map((text) => text.includes(long))).toEqual([true]);
});
