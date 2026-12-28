import { expect, test } from 'bun:test';
import { groupCaptainExchanges, isCaptainExchange } from './captain-exchanges.ts';
import type { TranscriptTurnEntry } from './chat-transcript-model.ts';

const blippy = { id: 'agt_blippy', kind: 'agent' } as const;
const tiny = { id: 'agt_tiny', kind: 'agent' } as const;
const zach = { id: 'usr_zach', kind: 'participant' } as const;

test('both sides land in one row, placed where the first message was sent', () => {
    expect(
        group(
            [entry(zach, 'asked', 0), entry(tiny, 'doubt', 3), entry(tiny, 'answer', 5)],
            [post(tiny.id, 'approval', 4), post(tiny.id, 'question', 1)]
        )
    ).toEqual(['asked', { got: ['doubt', 'answer'], sent: ['question', 'approval'], to: 'Tiny' }]);
});

test('a new row starts once the person or the owner speaks', () => {
    expect(
        group(
            [
                entry(tiny, 'first', 1),
                entry(blippy, 'said', 2),
                entry(tiny, 'second', 3),
                entry(zach, 'asked', 4),
            ],
            [post(tiny.id, 'later', 5)]
        )
    ).toEqual([
        { got: ['first'], sent: [], to: 'Tiny' },
        'said',
        { got: ['second'], sent: [], to: 'Tiny' },
        'asked',
        { got: [], sent: ['later'], to: 'Tiny' },
    ]);
});

test('each Captain gets their own row', () => {
    expect(
        group(
            [entry(zach, 'asked', 0), entry(tiny, 'answer', 3)],
            [post(tiny.id, 'to-tiny', 1), post('agt_rally', 'to-rally', 2, 'Rally')]
        )
    ).toEqual([
        'asked',
        { got: ['answer'], sent: ['to-tiny'], to: 'Tiny' },
        { got: [], sent: ['to-rally'], to: 'Rally' },
    ]);
});

function group(entries: TranscriptTurnEntry[], posts: ReturnType<typeof post>[]) {
    return groupCaptainExchanges(entries, { ownerAgentId: blippy.id, posts }).map((row) =>
        isCaptainExchange(row)
            ? {
                  got: row.items.map((item) => (item.kind === 'row' ? item.row.id : item.kind)),
                  sent: row.exchange.sent.map(({ messageId }) => messageId),
                  to: row.exchange.captainName,
              }
            : row.id
    );
}

function at(minute: number) {
    return new Date(Date.UTC(2026, 11, 28, 12, minute)).toISOString();
}

function post(agentId: string, messageId: string, minute: number, channelName = 'Tiny') {
    return {
        captain: { agentId, content: messageId, createdAt: at(minute) },
        channelName,
        chatId: `cht_${agentId}`,
        messageId,
    };
}

function entry(actor: typeof blippy | typeof tiny | typeof zach, id: string, minute: number) {
    const senderType = actor.kind === 'agent' ? ('agent' as const) : ('user' as const);
    return {
        actor,
        continuesPrevious: false,
        id,
        items: [
            {
                kind: 'row',
                row: {
                    actor,
                    connectsToNext: false,
                    connectsToPrevious: false,
                    id,
                    isFirstInGroup: true,
                    kind: 'message',
                    message: {
                        content: id,
                        id,
                        sender: actor === tiny ? 'Tiny' : 'Blippy',
                        senderType,
                        sourceSessionKey: 'hosted',
                        timestamp: at(minute),
                    },
                },
            },
        ],
        key: actor.id,
        kind: 'turn',
        participant: senderType,
        responseId: null,
        timestamp: at(minute),
    } satisfies TranscriptTurnEntry;
}
