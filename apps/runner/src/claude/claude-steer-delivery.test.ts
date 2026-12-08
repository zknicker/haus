import { expect, test } from 'bun:test';
import { noticeRig, receipt } from '../turn/notice-rig.test-support.ts';
import { turnEventGrammar } from '../turn/turn-event-grammar.test-support.ts';
import { claudeFixture, claudeReplay, lines } from './claude-replay.test-support.ts';
import { ClaudeTurn } from './claude-turn.ts';

const recorded = claudeFixture('steer-mid-tool');
const promptId = '32864178-df2f-4554-9266-4eb251f4916c';
const fixture = [
    ...recorded,
    {
        ...(recorded[46] as object),
        is_error: true,
        subtype: 'error_during_execution',
        user_message_uuids: [promptId],
    },
];
const toolUntil = lines(0, 16);
const steerQueued = 16;
const toolSettles = lines(17, 21);
const steerStarted = 21;
const answer = lines(22, 45);
const steerCompleted = 45;
const result = 46;
const interrupted = 47;
const notice = 'New message from Ada.';

function claudeTurn(options: { receiptMs?: number } = {}) {
    const replay = claudeReplay(fixture, {
        invocations: [['toolu_01X3p4asrkkWuqZsz1j31jk1', 'completed']],
    });
    const stop = new AbortController();
    const turn = new ClaudeTurn(replay.port, stop.signal, options.receiptMs);
    turn.start('Run sleep 5 with the bash tool.');
    return { replay, stop, turn };
}

test('a notice that arrives mid-tool is steered when the tool settles and consumed in the turn', async () => {
    const { replay, turn } = claudeTurn();
    const rig = await noticeRig(turn);
    replay.onSend((index) => index === 1 && replay.play([steerQueued]));

    replay.play(toolUntil);
    await rig.until('tool-call');
    const { accepted } = await rig.notify(notice);
    replay.play(toolSettles);
    expect(await accepted).toBe(true);
    replay.play([steerStarted, ...answer, steerCompleted, result]);

    expect(await rig.finish()).toMatchObject({ pending: null, returned: false });
    expect(rig.acks).toEqual([receipt]);
    expect(replay.sent.map(({ priority, text }) => ({ priority, text }))).toEqual([
        { priority: undefined, text: 'Run sleep 5 with the bash tool.' },
        { priority: 'next', text: notice },
    ]);
    expect(turnEventGrammar(rig.seen)).toEqual([]);
});

test('a notice with no tool in flight waits for a tool boundary, so a turn without one leaves it for the next turn', async () => {
    const { replay, turn } = claudeTurn();
    const rig = await noticeRig(turn);

    replay.play([...toolUntil, ...toolSettles]);
    await rig.until('tool-result');
    const { accepted } = await rig.notify(notice);
    replay.play([...answer, result]);

    expect(await rig.finish()).toMatchObject({
        pending: { notice, receipt },
        returned: false,
    });
    expect(await accepted).toBe(false);
    expect(rig.acks).toEqual([]);
    expect(replay.sent).toHaveLength(1);
    expect(turnEventGrammar(rig.seen)).toEqual([]);
});

test('a notice that reaches the boundary as the turn answers is refused as idle and kept', async () => {
    const { replay, turn } = claudeTurn();
    const rig = await noticeRig(turn);

    replay.play(toolUntil);
    await rig.until('tool-call');
    const { accepted } = await rig.notify(notice);
    replay.play([...toolSettles, ...answer, result]);

    expect(await accepted).toBe(false);
    expect(await rig.finish()).toMatchObject({
        pending: { notice, receipt },
        returned: false,
    });
    expect(rig.acks).toEqual([]);
    expect(replay.sent).toHaveLength(1);
    expect(turnEventGrammar(rig.seen)).toEqual([]);
});

test('a stop after Claude queued the steer discards it and returns the notice for the next turn', async () => {
    const { replay, stop, turn } = claudeTurn();
    const rig = await noticeRig(turn);
    replay.onSend((index) => index === 1 && replay.play([steerQueued]));

    replay.play(toolUntil);
    await rig.until('tool-call');
    const { accepted } = await rig.notify(notice);
    replay.play(toolSettles);
    expect(await accepted).toBe(true);
    replay.stillQueue([replay.sent[1]?.uuid ?? '']);
    stop.abort();
    replay.play([interrupted]);

    expect(await rig.finish()).toMatchObject({ pending: { notice }, returned: true });
    expect(rig.acks).toEqual([receipt]);
    expect(rig.seen.at(-1)).toEqual({ type: 'abort' });
    expect(turnEventGrammar(rig.seen)).toEqual([]);
});

test('a steer Claude never acknowledges is not acked, and the notice stays pending when the turn stops', async () => {
    const { replay, stop, turn } = claudeTurn({ receiptMs: 0 });
    const rig = await noticeRig(turn);

    replay.play(toolUntil);
    await rig.until('tool-call');
    const { accepted } = await rig.notify(notice);
    replay.play(toolSettles);
    expect(await accepted).toBe(false);
    replay.stillQueue([replay.sent[1]?.uuid ?? '']);
    stop.abort();
    replay.play([interrupted]);

    expect(await rig.finish()).toMatchObject({
        pending: { notice, receipt },
        returned: false,
    });
    expect(rig.acks).toEqual([]);
    expect(turnEventGrammar(rig.seen)).toEqual([]);
});
