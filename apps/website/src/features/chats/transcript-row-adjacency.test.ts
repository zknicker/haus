import { expect, test } from 'bun:test';
import type { TranscriptEntry } from './chat-transcript-model.ts';
import {
    buildTranscriptRenderRows,
    type TranscriptRenderRow,
} from './chat-transcript-row-model.ts';
import type { TranscriptMessageRow } from './transcript-contract.ts';
import { areTranscriptRenderRowsEqual } from './transcript-render-row-equality.ts';

test('a system entry or a day divider between two messages breaks the author group', () => {
    const system: TranscriptEntry = {
        id: 'sys_1',
        item: { kind: 'row', row: messageRow('sys_1', 'system', '2026-07-13T10:01:00.000Z') },
        kind: 'system',
        timestamp: '2026-07-13T10:01:00.000Z',
    };
    const afterSystem = buildTranscriptRenderRows(
        [
            turn({ actorId: 'tiny', id: 'msg_1', minute: 0 }),
            system,
            turn({ actorId: 'tiny', id: 'msg_2', minute: 2 }),
        ],
        0
    );
    const nextDay = buildTranscriptRenderRows(
        [
            turn({ actorId: 'tiny', id: 'msg_1', minute: 0 }),
            turn({ actorId: 'tiny', day: 14, id: 'msg_2', minute: 0 }),
        ],
        0
    );

    expect(entryRow(afterSystem, 'msg_2').followsAuthor).toBe(false);
    expect(entryRow(nextDay, 'msg_2').followsAuthor).toBe(false);
});

test('the same author within the window stacks under the previous bubble', () => {
    const rows = buildTranscriptRenderRows(
        [
            turn({ actorId: 'tiny', id: 'msg_1', minute: 0 }),
            turn({ actorId: 'tiny', id: 'msg_2', minute: 2 }),
            turn({ actorId: 'tiny', id: 'msg_3', minute: 9 }),
            turn({ actorId: 'cove', id: 'msg_4', minute: 9 }),
        ],
        0
    );

    expect(
        ['msg_1', 'msg_2', 'msg_3', 'msg_4'].map((id) => entryRow(rows, id).followsAuthor)
    ).toEqual([false, true, false, false]);
});

test('a same-author follow-up to the same parent shares the first quote', () => {
    const rows = buildTranscriptRenderRows(
        [
            turn({ id: 'msg_parent', minute: 0 }),
            turn({ actorId: 'tiny', id: 'msg_a', minute: 1, parentId: 'msg_parent' }),
            turn({ actorId: 'tiny', id: 'msg_b', minute: 2, parentId: 'msg_parent' }),
            turn({ actorId: 'tiny', id: 'msg_c', minute: 3, parentId: 'msg_other' }),
            turn({ actorId: 'cove', id: 'msg_d', minute: 4, parentId: 'msg_other' }),
            turn({ actorId: 'cove', id: 'msg_e', minute: 5 }),
            turn({ actorId: 'cove', id: 'msg_f', minute: 6, parentId: 'msg_other' }),
        ],
        0
    );

    expect(
        ['msg_a', 'msg_b', 'msg_c', 'msg_d', 'msg_e', 'msg_f'].map(
            (id) => entryRow(rows, id).sharesQuote
        )
    ).toEqual([false, true, false, false, false, false]);
});

test('a same-author follow-up that opens a new quote reopens its author', () => {
    const rows = buildTranscriptRenderRows(
        [
            turn({ actorId: 'tiny', id: 'msg_a', minute: 0 }),
            turn({ actorId: 'tiny', id: 'msg_b', minute: 1, parentId: 'msg_a' }),
            turn({ actorId: 'tiny', id: 'msg_c', minute: 2, parentId: 'msg_a' }),
            turn({ actorId: 'tiny', id: 'msg_d', minute: 3 }),
        ],
        0
    );

    expect(['msg_b', 'msg_c', 'msg_d'].map((id) => entryRow(rows, id).followsAuthor)).toEqual([
        false,
        true,
        true,
    ]);
});

test('an adjacency change makes the memoized row render again', () => {
    const first = entryRow(
        buildTranscriptRenderRows([turn({ id: 'msg_1', minute: 0 })], 0),
        'msg_1'
    );

    expect(areTranscriptRenderRowsEqual(first, { ...first, followsAuthor: true })).toBe(false);
    expect(areTranscriptRenderRowsEqual(first, { ...first, sharesQuote: true })).toBe(false);
});

function entryRow(rows: TranscriptRenderRow[], id: string) {
    const row = rows.find((candidate) => candidate.id === id);

    if (row?.kind !== 'entry') {
        throw new Error(`no entry row ${id}`);
    }

    return row;
}

function turn({
    actorId = 'usr_zach',
    day = 13,
    id,
    minute,
    parentId,
}: {
    actorId?: string;
    day?: number;
    id: string;
    minute: number;
    parentId?: string;
}) {
    const timestamp = `2026-07-${String(day)}T10:0${String(minute)}:00.000Z`;
    const agent = actorId !== 'usr_zach';
    const row = messageRow(id, agent ? 'agent' : 'user', timestamp, parentId);

    return {
        actor: { id: actorId, kind: agent ? 'agent' : 'participant' },
        continuesPrevious: false,
        id,
        items: [{ kind: 'row', row }],
        key: id,
        kind: 'turn',
        participant: agent ? 'agent' : 'user',
        responseId: null,
        timestamp,
    } satisfies TranscriptEntry;
}

function messageRow(
    id: string,
    senderType: 'agent' | 'system' | 'user',
    timestamp: string,
    parentId?: string
) {
    const parent = {
        author: { kind: 'human' as const, profile: undefined, userId: 'usr_zach' },
        content: 'Parent',
        createdAt: timestamp,
        id: parentId ?? '',
        sequence: 1,
    };

    return {
        actor: null,
        connectsToNext: false,
        connectsToPrevious: false,
        id,
        isFirstInGroup: true,
        kind: 'message',
        message: {
            content: id,
            id,
            reply: parentId
                ? { parent, parentMessageId: parentId, root: parent, rootMessageId: parentId }
                : null,
            sender: id,
            senderType,
            sourceSessionKey: '',
            timestamp,
        },
    } satisfies TranscriptMessageRow;
}
