import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live } from '../runner-test-server.ts';
import type { RuntimeSession } from '../turn/runtime-driver.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import {
    antigravityRig,
    ask,
    calls,
    captainPolicy,
    conversationOf,
    inTurn,
    ran,
    says,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

const turns = 12;

const asksForTool = (event: TurnEvent) =>
    event.type === 'progress' && event.nativeType === 'tool_call';

async function steeredAtPermission(
    session: RuntimeSession,
    steers: readonly string[],
    { onSteered, signal = live() }: { onSteered?: () => void; signal?: AbortSignal } = {}
) {
    const turn = await session.startTurn({ prompt: 'Work.', signal });
    const sent: ReturnType<RuntimeSession['steer']>[] = [];
    let last: TurnEvent | undefined;
    for await (const event of turn.events) {
        last = event;
        if (sent.length === 0 && asksForTool(event)) {
            sent.push(...steers.map((text) => session.steer(text)));
            onSteered?.();
        }
    }
    await turn.settle();
    return { last, results: await Promise.all(sent), unconsumed: turn.unconsumedSteers() };
}

test('messages that cross a permission request reach Gemini once and in order', async () => {
    for (let round = 0; round < turns; round += 1) {
        const rig = await antigravityRig({
            answer: inTurn(
                () => calls('bash', { command: 'one' }),
                () => calls('bash', { command: 'two' }),
                () => says('Done.')
            ),
            tools: { bash: () => ran('ok') },
        });
        const session = await rig.open(undefined, { policy: captainPolicy });
        const { last, results, unconsumed } = await steeredAtPermission(session, [
            'FIRST NOTICE',
            'SECOND NOTICE',
        ]);
        expect(last).toMatchObject({ type: 'turn-finish' });
        expect(results).toEqual([{ delivered: true }, { delivered: true }]);
        expect(unconsumed).toEqual([]);
        const seen = conversationOf(rig.gemini.requests.at(-1));
        expect(seen?.match(/(FIRST|SECOND) NOTICE/gu)).toEqual(['FIRST NOTICE', 'SECOND NOTICE']);
        await drainCleanups();
    }
});

test('a message that crosses a permission request as the turn is stopped is in the session or handed back', async () => {
    for (let round = 0; round < turns; round += 1) {
        const rig = await antigravityRig({
            answer: inTurn(() => calls('bash', { command: 'one' })),
            tools: { bash: () => ran('ok') },
        });
        const session = await rig.open(undefined, { policy: captainPolicy });
        const stop = new AbortController();
        const { last, unconsumed } = await steeredAtPermission(session, ['FIRST NOTICE'], {
            onSteered: () => stop.abort(),
            signal: stop.signal,
        });
        expect(last).toMatchObject({ type: 'abort' });
        await ask(session, 'And now?');
        const isInSession = conversationOf(rig.gemini.requests.at(-1))?.includes('FIRST NOTICE');
        expect(unconsumed).toEqual(isInSession ? [] : ['FIRST NOTICE']);
        await drainCleanups();
    }
});

test('messages that wait when Antigravity dies are all handed back', async () => {
    const rig = await antigravityRig({
        answer: inTurn(() => calls('bash', { command: 'one' })),
        tools: { bash: () => ran('ok') },
    });
    const session = await rig.open(undefined, { policy: captainPolicy });
    const { last, unconsumed } = await steeredAtPermission(
        session,
        ['FIRST NOTICE', 'SECOND NOTICE'],
        { onSteered: () => void rig.harness.close() }
    );
    expect(last).toMatchObject({ type: 'error' });
    expect(unconsumed).toEqual(['FIRST NOTICE', 'SECOND NOTICE']);
});
