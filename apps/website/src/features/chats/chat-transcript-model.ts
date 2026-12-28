import type { CaptainExchange } from './captain-exchanges.ts';
import { getTranscriptItemKey } from './chat-transcript-item-utils.ts';
import { markReplyContinuations } from './reply-continuation.ts';
import type {
    TranscriptActiveReply,
    TranscriptActor,
    TranscriptRow,
} from './transcript-contract.ts';
import { buildTranscriptItems } from './transcript-item-list.ts';
import {
    isActivityBackedMessageRow,
    isStreamingPostMessageRow,
    getItemParticipant,
    getItemResponseId,
    getItemRunId,
    getItemSessionKey,
    getItemTimestamp,
    parseTimestamp,
    type TranscriptItem,
} from './transcript-items.ts';

export {
    getItemRunId,
    getItemSessionKey,
    getItemTimestamp,
    isActivityBackedMessageRow,
    isStreamingPostMessageRow,
    type TranscriptItem,
} from './transcript-items.ts';
export type { TranscriptActor, TranscriptRow } from './transcript-contract.ts';

export interface ConversationMessageLayout {
    agentMessages?: 'bubble' | 'prose';
    showAgentIdentity: boolean;
    showHumanIdentity: boolean;
}

export interface TranscriptSystemEntry {
    id: string;
    item: TranscriptItem;
    kind: 'system';
    timestamp: string | null;
}

export interface TranscriptTurnEntry {
    actor: TranscriptActor;
    continuesPrevious: boolean;
    exchange?: CaptainExchange;
    id: string;
    items: TranscriptItem[];
    key: string;
    kind: 'turn';
    participant: 'agent' | 'user';
    responseId: string | null;
    timestamp: string | null;
}

export type TranscriptEntry = TranscriptSystemEntry | TranscriptTurnEntry;

const turnMaxGapMs = 5 * 60 * 1000;

export function buildTranscriptEntries(input: {
    activeReplies?: readonly TranscriptActiveReply[];
    rows: TranscriptRow[];
}) {
    const items = buildTranscriptItems(input);
    const entries: TranscriptEntry[] = [];
    const anchorsByRun = new Map<string, TranscriptTurnEntry>();
    const anchorsByResponse = new Map<string, TranscriptTurnEntry>();
    const attachments: TranscriptTurnEntry[] = [];
    const usedIds = new Set<string>();

    const pushTurnEntry = (
        item: TranscriptItem,
        participant: 'agent' | 'user',
        options: { attachment?: boolean } = {}
    ) => {
        const responseId = getItemResponseId(item);
        const runId = participant === 'agent' ? getItemRunId(item) : null;
        const candidate =
            participant === 'agent' && !options.attachment
                ? runId
                    ? `turn:${runId}`
                    : responseId
                      ? `turn:${responseId}`
                      : getTranscriptItemKey(item)
                : getTranscriptItemKey(item);
        const id = usedIds.has(candidate) ? getTranscriptItemKey(item) : candidate;
        usedIds.add(id);
        const entry: TranscriptTurnEntry = {
            actor: getItemActor(item),
            id,
            items: [item],
            key: getTurnKey(item, participant),
            kind: 'turn',
            participant,
            responseId,
            continuesPrevious: false,
            timestamp: getItemTimestamp(item),
        };
        entries.push(entry);
        return entry;
    };

    for (const item of items) {
        const participant = getItemParticipant(item);

        if (participant === 'system') {
            entries.push({
                id: getTranscriptItemKey(item),
                item,
                kind: 'system',
                timestamp: getItemTimestamp(item),
            });
            continue;
        }

        if (participant === 'user') {
            const previous = entries.at(-1);
            if (previous?.kind === 'turn' && canAppendUserMessage(previous, item)) {
                previous.items.push(item);
                continue;
            }

            pushTurnEntry(item, 'user');
            continue;
        }

        if (isTurnAttachmentItem(item)) {
            attachments.push(pushTurnEntry(item, 'agent', { attachment: true }));
            continue;
        }

        const entry = pushTurnEntry(item, 'agent');
        const runId = getItemRunId(item);
        if (runId && !anchorsByRun.has(runId)) {
            anchorsByRun.set(runId, entry);
        }

        if (entry.responseId && !anchorsByResponse.has(entry.responseId)) {
            anchorsByResponse.set(entry.responseId, entry);
        }
    }

    reconcileAttachments(entries, attachments, anchorsByRun, anchorsByResponse);
    return markReplyContinuations(entries);
}

function isTurnAttachmentItem(item: TranscriptItem) {
    if (item.kind !== 'row') {
        return false;
    }

    if (isActivityBackedMessageRow(item.row) && item.row.kind === 'message') {
        return item.row.message.senderType === 'agent';
    }

    return (
        item.row.kind === 'widget' ||
        item.row.kind === 'tool' ||
        item.row.kind === 'subagent' ||
        (item.row.kind === 'system' &&
            (item.row.systemKind === 'turnStatus' ||
                item.row.systemKind === 'artifact' ||
                item.row.systemKind === 'thinking'))
    );
}

function canAppendUserMessage(entry: TranscriptTurnEntry, item: TranscriptItem) {
    if (entry.participant !== 'user' || entry.key !== getTurnKey(item, 'user')) {
        return false;
    }

    const previous = entry.items.at(-1);

    if (hasAttachedWork(item) || (previous && hasAttachedWork(previous))) {
        return false;
    }

    const currentTimestamp = parseTimestamp(getItemTimestamp(item));
    const previousTimestamp = parseTimestamp(previous ? getItemTimestamp(previous) : null);

    return Math.abs(currentTimestamp - previousTimestamp) <= turnMaxGapMs;
}

function hasAttachedWork(item: TranscriptItem) {
    const row = item.kind === 'row' && item.row.kind === 'message' ? item.row : null;
    return Boolean(row?.entity?.attachedWork || row?.message.claim || row?.message.reply);
}

function getTurnKey(item: TranscriptItem, participant: 'agent' | 'user') {
    return `${participant}:${getItemActorKey(item)}:${getItemSessionKey(item) ?? 'no-session'}`;
}

function getItemActor(item: TranscriptItem) {
    if (item.kind === 'activeReply' || item.kind === 'activeStatus') {
        return { id: item.reply.agentId, kind: 'agent' } satisfies TranscriptActor;
    }

    if (item.row.kind === 'system' && item.row.systemKind === 'turnStatus') {
        return { id: item.row.turnStatus.agentId, kind: 'agent' } satisfies TranscriptActor;
    }

    if (item.row.kind !== 'system') {
        return item.row.actor;
    }

    return null;
}

function getItemActorKey(item: TranscriptItem) {
    return getActorKey(getItemActor(item)) ?? 'system';
}

function getActorKey(actor: TranscriptActor) {
    if (actor) {
        return `${actor.kind}:${actor.id}`;
    }
    return null;
}

export function findTranscriptEntryActiveReply(
    entry: TranscriptEntry,
    activeReplies: readonly TranscriptActiveReply[]
) {
    if (entry.kind !== 'turn' || entry.participant !== 'agent') {
        return null;
    }

    const liveItem = entry.items.find(
        (item): item is Extract<TranscriptItem, { kind: 'activeReply' | 'activeStatus' }> =>
            item.kind === 'activeReply' || item.kind === 'activeStatus'
    );

    if (liveItem) {
        return activeReplies.find((reply) => reply.runId === liveItem.reply.runId) ?? null;
    }

    return activeReplies.find((reply) => transcriptEntryUsesActiveReply(entry, reply)) ?? null;
}

export function transcriptEntryUsesActiveReply(
    entry: TranscriptEntry,
    activeReply: TranscriptActiveReply | null
) {
    if (!activeReply || entry.kind !== 'turn' || entry.participant !== 'agent') {
        return false;
    }

    if (entry.items.some((item) => item.kind === 'activeReply' || item.kind === 'activeStatus')) {
        return true;
    }

    if (
        entry.items.some(
            (item) =>
                item.kind === 'row' &&
                item.row.kind === 'message' &&
                !(isActivityBackedMessageRow(item.row) || isStreamingPostMessageRow(item.row))
        )
    ) {
        return false;
    }

    return entry.items.some((item) => getItemSessionKey(item) === activeReply.sessionKey);
}

function reconcileAttachments(
    entries: TranscriptEntry[],
    attachments: TranscriptTurnEntry[],
    anchorsByRun: Map<string, TranscriptTurnEntry>,
    anchorsByResponse: Map<string, TranscriptTurnEntry>
) {
    for (const entry of attachments) {
        const item = entry.items[0];
        if (!item) {
            continue;
        }

        const runId = getItemRunId(item);
        const anchor =
            (runId ? anchorsByRun.get(runId) : undefined) ??
            (entry.responseId ? anchorsByResponse.get(entry.responseId) : undefined);

        if (!anchor || anchor === entry) {
            if (runId && !anchorsByRun.has(runId)) {
                anchorsByRun.set(runId, entry);
            }
            if (entry.responseId && !anchorsByResponse.has(entry.responseId)) {
                anchorsByResponse.set(entry.responseId, entry);
            }
            continue;
        }

        anchor.items.push(item);
        anchor.responseId ??= entry.responseId;
        entries.splice(entries.indexOf(entry), 1);
    }
}
