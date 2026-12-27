import { afterEach, expect, setSystemTime, test } from 'bun:test';
import type { IdleCompactionResult } from '../idle-compaction/idle-compaction.ts';
import { drainCleanups } from '../runner-test-server.ts';
import {
    antigravityRig,
    ask,
    calls,
    captainPolicy,
    conversationOf,
    type GeminiRequest,
    inTurn,
    ran,
    says,
    systemPromptOf,
} from './antigravity-stand-in.ts';

function textsOf(request: GeminiRequest | undefined) {
    return (request?.body.contents ?? []).flatMap(({ parts }) =>
        parts.map(({ text }) => text ?? '')
    );
}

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

test('a running turn gets back only the messages the summary cut, after rules and memory', async () => {
    const older = `${'Visit notes. '.repeat(1000)}Shop 600 opens at noon.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Noted.'),
            () => says('Sure.'),
            () => calls('bash', { command: 'read' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => calls('bash', { command: 'again' }, 2000),
            () => says('Done.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('read') },
    });
    const session = await rig.open();
    await ask(session, older);
    await ask(session, 'Any questions?');
    await ask(session, 'Read a lot.', {
        context: { changes: '', current: { memory: null, rules: 'RULE: be kind.' } },
    });

    const texts = textsOf(rig.gemini.requests.at(-1));
    const restated = texts.find((text) => text.includes('<haus-summarized>'));
    expect(restated).toContain('RULE: be kind.');
    expect(restated).toContain(older);
    expect(restated).not.toContain('Any questions?');
    expect(restated).not.toContain('Read a lot.');
});

test('an old message that left the summary long ago waits for the next turn', async () => {
    const old = `${'Visit notes. '.repeat(1000)}Shop 600 opens at noon.`;
    const notes = Array.from({ length: 10 }, (_, index) => `Note ${index}.`);
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Noted.'),
            ...notes.map(() => () => says('Sure.')),
            () => calls('bash', { command: 'read' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => calls('bash', { command: 'again' }, 2000),
            () => says('Done.', 2100),
            () => says('At noon.', 2200)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('read') },
    });
    const session = await rig.open();
    for (const text of [old, ...notes, 'Read a lot.']) {
        await ask(session, text);
    }
    expect(conversationOf(rig.gemini.requests.at(-1))).not.toContain('Shop 600');
    await ask(session, 'When does shop 600 open?');
    expect(conversationOf(rig.gemini.requests.at(-1))).toContain(old);
});

test('a running turn gets nothing back when the summary kept every message', async () => {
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
    const events = await ask(await rig.open(), 'Read a lot.', {
        context: {
            changes: 'RULE: be kind.',
            current: { memory: null, rules: 'RULE: be kind.' },
        },
    });
    expect(conversationOf(rig.gemini.requests.at(-1))).not.toContain('haus-summarized');
    expect(events.at(-1)?.type).toBe('turn-finish');
});

test('a turn whose message the summary cut goes on once, knowing what it did and wrote', async () => {
    const long = `${'Visit notes. '.repeat(1000)}Then run the second command.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'first' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('The first one ran.', 2000),
            () => calls('bash', { command: 'second' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('Both ran.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('ok') },
    });
    const events = await ask(await rig.open(), long);
    const [, , cut, goesOn] = rig.gemini.requests.map(conversationOf);
    expect(cut?.includes('second command')).toBe(false);
    expect(goesOn?.includes(long)).toBe(true);
    const asked = goesOn?.slice(goesOn.indexOf('<haus-cut-request>'));
    expect(asked).toContain('bash {\\\"command\\\":\\\"first\\\"}');
    expect(asked).toContain('wrote: The first one ran.');
    expect(rig.gemini.requests).toHaveLength(6);
    expect(events.filter(({ type }) => type === 'turn-finish')).toHaveLength(1);
    expect(events.at(-1)?.type).toBe('turn-finish');
});

test('a finished turn whose message survived is not asked again, and the next one gets the older messages', async () => {
    const older = `${'Visit notes. '.repeat(1000)}Shop 600 opens at noon.`;
    const rig = await antigravityRig({
        answer: inTurn(
            () => says('Noted.'),
            () => calls('bash', { command: 'deploy' }, 60_000),
            () => says('SUMMARY OF IT ALL', 60_500),
            () => says('Deployed.', 2000),
            () => says('At noon.', 2100)
        ),
        settings: { compactAtTokens: 50_000 },
        tools: { bash: () => ran('ok') },
    });
    const session = await rig.open();
    await ask(session, older);
    const events = await ask(session, 'Deploy once.');
    expect(rig.gemini.requests).toHaveLength(4);
    expect(conversationOf(rig.gemini.requests[3])).toContain('Deploy once.');
    expect(conversationOf(rig.gemini.requests[3]).includes(older)).toBe(false);
    expect(events.at(-1)?.type).toBe('turn-finish');

    await ask(session, 'When does shop 600 open?');
    expect(rig.gemini.requests).toHaveLength(5);
    expect(conversationOf(rig.gemini.requests[4]).includes(older)).toBe(true);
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
