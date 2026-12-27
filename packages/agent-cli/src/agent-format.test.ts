import { expect, test } from 'bun:test';
import type { AgentCliMessage } from './agent-api-schemas.ts';
import { formatDeliveryEnvelope, formatHistoryLine } from './agent-format.ts';

function message(overrides: Partial<AgentCliMessage> = {}) {
    return {
        attachments: [],
        author: { id: 'agt_orbit', kind: 'agent', label: 'Orbit', metadata: {} },
        body_kind: 'text',
        chat_id: 'cht_product',
        content: 'The migration is staged. Should I run it?',
        created_at: '2026-09-03T12:00:00.000Z',
        deleted_at: null,
        delivery_id: null,
        id: 'msg_1a2b3c4d5e6f',
        metadata: {},
        nonce: 'msg-1',
        role: 'assistant',
        sender: { description: null, handle: 'orbit', type: 'agent' },
        sequence: 7,
        ...overrides,
    } satisfies AgentCliMessage;
}

test('an ordinary Message carries no suffix, and the suffixes keep their order', () => {
    expect(formatHistoryLine(message())).toEndWith(
        '] orbit: The migration is staged. Should I run it?'
    );
    expect(
        formatHistoryLine(
            message({
                attachments: [{ filename: 'plan.md', id: 'att_1' }],
                claim: {
                    assignee: { handle: 'scout', id: 'agt_scout' },
                    claimed_at: null,
                    created_at: '2026-09-03T12:00:00.000Z',
                    number: 3,
                    origin: 'composed',
                    status: 'in_progress',
                    updated_at: '2026-09-03T12:00:00.000Z',
                },
            })
        )
    ).toEndWith(
        '[1 attachment: plan.md (id:att_1) — use haus attachment view to download]' +
            ' [claim #3 status=in_progress assignee=@scout]'
    );
});

test('a creating Message names the Agent it created, and says when that Agent is gone', () => {
    const created = {
        agent_id: 'agt_scout',
        description: 'Keeps release notes current.',
        display_name: 'Scout',
        handle: 'scout',
        retired: false,
    };
    const creation = message({
        agent_created: created,
        body_kind: 'agent-created',
        content: 'Scout is on the team now; they own release notes.',
    });

    expect(formatHistoryLine(creation)).toEndWith(
        'Scout is on the team now; they own release notes. [created @scout]'
    );
    expect(formatDeliveryEnvelope('#product', creation)).toEndWith('[created @scout]');
    expect(
        formatHistoryLine(
            message({
                agent_created: { ...created, retired: true },
                body_kind: 'agent-created',
            })
        )
    ).toEndWith('[created @scout (retired)]');
});

const zach = { handle: 'zach', id: 'usr_zach' };
const blippy = { handle: 'blippy', id: 'agt_blippy' };

test('a Message with no reactions carries no reactions suffix', () => {
    expect(formatHistoryLine(message({ reactions: [] }))).toEndWith('Should I run it?');
    expect(formatHistoryLine(message({ reactions: [{ actors: [], emoji: '👍' }] }))).toEndWith(
        'Should I run it?'
    );
});

test('reactions ride the read line grouped by emoji in arrival order', () => {
    expect(formatHistoryLine(message({ reactions: [{ actors: [zach], emoji: '👍' }] }))).toEndWith(
        'Should I run it? [reactions: 👍 @zach]'
    );
    const grouped = message({
        reactions: [
            { actors: [zach, blippy], emoji: '👍' },
            { actors: [zach], emoji: '🎉' },
        ],
    });
    expect(formatHistoryLine(grouped)).toEndWith(
        'Should I run it? [reactions: 👍 @zach, @blippy · 🎉 @zach]'
    );
    expect(formatDeliveryEnvelope('#product', grouped)).toEndWith(
        '[reactions: 👍 @zach, @blippy · 🎉 @zach]'
    );
});

test('a long actor list is capped, and a handleless actor reads as unknown', () => {
    const actors = [
        zach,
        blippy,
        { handle: null, id: 'usr_x' },
        ...['a', 'b', 'c'].map((h) => ({ handle: h, id: h })),
    ];
    expect(formatHistoryLine(message({ reactions: [{ actors, emoji: '👀' }] }))).toEndWith(
        '[reactions: 👀 @zach, @blippy, @unknown +3 more]'
    );
});

test('reactions follow every other suffix', () => {
    expect(
        formatHistoryLine(
            message({
                attachments: [{ filename: 'plan.md', id: 'att_1' }],
                reactions: [{ actors: [zach], emoji: '👍' }],
            })
        )
    ).toEndWith('download] [reactions: 👍 @zach]');
});

test("read and check lines print explicit UTC and a human sender's saved zone", () => {
    const human = message({
        sender: { description: null, handle: 'sam', timezone: 'America/Chicago', type: 'human' },
    });
    expect(formatHistoryLine(human)).toStartWith(
        '[seq=7 msg=msg_1a2b3c4d5e6f time=2026-09-03 12:00:00 UTC sender_tz=America/Chicago type=human]'
    );
    expect(formatDeliveryEnvelope('#general', human)).toStartWith(
        '[target=#general msg=1a2b3c4d time=2026-09-03 12:00:00 UTC sender_tz=America/Chicago type=human] sam:'
    );
    expect(formatDeliveryEnvelope('#general', message())).toStartWith(
        '[target=#general msg=1a2b3c4d time=2026-09-03 12:00:00 UTC type=agent] orbit:'
    );
});

const openDecision = {
    addressee_handle: 'ada',
    answer_option_index: null,
    close_reason: null,
    due_at: null,
    evidence: 'Friday ships without the reshot photos.',
    id: 'dcs_1234567890abcdef',
    options: ['Friday', 'Monday'],
    question: 'Launch Friday or Monday?',
    recommended_index: 1,
    status: 'open' as const,
};

test('a Decision Message carries its state, its outcome once closed, and who decides', () => {
    const asked = (decision: Partial<typeof openDecision> | object) =>
        message({ body_kind: 'decision', decision: { ...openDecision, ...decision } });

    expect(formatHistoryLine(asked({}))).toEndWith('[decision status=open to=@ada]');
    expect(formatDeliveryEnvelope('#shop', asked({}))).toEndWith('[decision status=open to=@ada]');
    expect(formatHistoryLine(asked({ answer_option_index: 1, status: 'answered' }))).toEndWith(
        '[decision status=answered option=2 to=@ada]'
    );
    expect(formatHistoryLine(asked({ status: 'answered' }))).toEndWith(
        '[decision status=answered text to=@ada]'
    );
    expect(formatHistoryLine(asked({ status: 'withdrawn' }))).toEndWith(
        '[decision status=withdrawn to=@ada]'
    );
    expect(
        formatHistoryLine(asked({ close_reason: 'addressee_left', status: 'closed' }))
    ).toEndWith('[decision status=closed reason=addressee_left to=@ada]');
    expect(formatHistoryLine(asked({ addressee_handle: null }))).toEndWith(
        '[decision status=open to=-]'
    );
});

test('an answer to a Decision reads as one, before any reactions', () => {
    const answer = message({
        body_kind: 'decision-reply',
        content: 'Monday',
        reactions: [{ actors: [blippy], emoji: '👍' }],
        sender: { description: null, handle: 'ada', type: 'human' },
    });
    expect(formatHistoryLine(answer)).toEndWith(
        'ada: Monday [decision answer] [reactions: 👍 @blippy]'
    );
});

test('an answer to a question asked for someone names the message still waiting, however it is read', () => {
    const answer = message({
        asked_in: { message_id: 'msg_9f8e7d6c5b4a', target: 'captain:@orbit' },
        content: 'Yes, twice.',
    });
    const waiting =
        'Yes, twice.\n  asked in captain:@orbit msg=9f8e7d6c, which is still waiting for the finished answer: `haus message send --target "captain:@orbit" --reply-to 9f8e7d6c --done`';
    expect(formatHistoryLine(answer)).toEndWith(waiting);
    expect(formatDeliveryEnvelope('#retries', answer)).toEndWith(waiting);
});
