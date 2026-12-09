import type { TranscriptEntry, TranscriptItem, TranscriptRow } from './chat-transcript-model.ts';

type MessageRow = Extract<TranscriptRow, { kind: 'message' }>;
type TurnEntry = Extract<TranscriptEntry, { kind: 'turn' }>;

export interface TranscriptEntryAdjacency {
    followsAuthor: boolean;
    sharesQuote: boolean;
}

const authorGroupMaxGapMs = 5 * 60 * 1000;
const noAdjacency = { followsAuthor: false, sharesQuote: false } satisfies TranscriptEntryAdjacency;

export function getEntryAdjacency(previous: TranscriptEntry | null, entry: TranscriptEntry) {
    if (previous?.kind !== 'turn' || entry.kind !== 'turn') {
        return noAdjacency;
    }

    const previousMessage = lastMessageRow(previous.items);
    const sameAuthorNearby =
        previous.participant === entry.participant &&
        sameActor(previous, entry) &&
        withinGroupingWindow(
            previousMessage?.message.timestamp ?? previous.timestamp,
            entry.timestamp
        );
    const parentId = firstMessageRow(entry.items)?.message.reply?.parentMessageId ?? null;
    const sharesQuote = Boolean(
        sameAuthorNearby && parentId && previousMessage?.message.reply?.parentMessageId === parentId
    );

    return {
        followsAuthor: sameAuthorNearby && (!parentId || sharesQuote),
        sharesQuote,
    } satisfies TranscriptEntryAdjacency;
}

function sameActor(previous: TurnEntry, entry: TurnEntry) {
    return Boolean(
        previous.actor &&
        entry.actor &&
        previous.actor.kind === entry.actor.kind &&
        previous.actor.id === entry.actor.id
    );
}

function withinGroupingWindow(previous: string | null, next: string | null) {
    const previousTime = previous ? Date.parse(previous) : Number.NaN;
    const nextTime = next ? Date.parse(next) : Number.NaN;

    return (
        !(Number.isNaN(previousTime) || Number.isNaN(nextTime)) &&
        nextTime - previousTime <= authorGroupMaxGapMs
    );
}

function lastMessageRow(items: readonly TranscriptItem[]) {
    return firstMessageRow([...items].reverse());
}

function firstMessageRow(items: readonly TranscriptItem[]) {
    const item = items.find(
        (candidate) => candidate.kind === 'row' && candidate.row.kind === 'message'
    );

    return item?.kind === 'row' && item.row.kind === 'message'
        ? (item.row satisfies MessageRow)
        : null;
}
