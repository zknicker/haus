import { getTranscriptItemKey } from './chat-transcript-item-utils.ts';
import { markReplyContinuations } from './reply-continuation.ts';
import type {
    TranscriptActiveReply,
    TranscriptActor,
    TranscriptRow,
} from './transcript-contract.ts';

export type { TranscriptActor, TranscriptRow } from './transcript-contract.ts';

export interface ConversationMessageLayout {
    agentMessages?: 'bubble' | 'prose';
    showAgentIdentity: boolean;
    showHumanIdentity: boolean;
}

export type TranscriptItem =
    | { kind: 'activeReply'; reply: TranscriptActiveReply }
    | { kind: 'activeStatus'; reply: TranscriptActiveReply; status: 'thinking' }
    | { kind: 'row'; row: TranscriptRow };

export interface TranscriptSystemEntry {
    id: string;
    item: TranscriptItem;
    kind: 'system';
    timestamp: string | null;
}

export interface TranscriptTurnEntry {
    actor: TranscriptActor;
    continuesPrevious: boolean;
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

export function getItemRunId(item: TranscriptItem) {
    if (item.kind === 'activeReply' || item.kind === 'activeStatus') {
        return item.reply.runId;
    }

    if (item.row.kind === 'message') {
        const fromMetadata = runtimeMetadataRunId(item.row.message.metadata);

        if (fromMetadata) {
            return fromMetadata;
        }
    }

    if (item.row.kind === 'system' && item.row.systemKind === 'turnStatus') {
        return item.row.turnStatus.runId;
    }

    if ('runId' in item.row && typeof item.row.runId === 'string' && item.row.runId.length > 0) {
        return item.row.runId;
    }

    if (item.row.kind === 'subagent') {
        return item.row.subagent.runId;
    }

    if (item.row.kind === 'system' && item.row.systemKind === 'thinking') {
        const messageId = item.row.thinking.messageId.trim();

        if (isLikelyRunId(messageId)) {
            return messageId;
        }
    }

    return null;
}

function runtimeMetadataRunId(metadata: Record<string, unknown> | null | undefined) {
    const runtime = metadata?.runtime;

    if (!(runtime && typeof runtime === 'object' && !Array.isArray(runtime))) {
        return null;
    }

    const runId = (runtime as Record<string, unknown>).runId;

    return typeof runId === 'string' && runId.trim().length > 0 ? runId : null;
}

function isLikelyRunId(value: string) {
    return value.startsWith('run_') || value.startsWith('run-');
}

function buildTranscriptItems(input: {
    activeReplies?: readonly TranscriptActiveReply[];
    rows: TranscriptRow[];
}) {
    const activeReplies = (input.activeReplies ?? []).filter(
        (reply) =>
            !(
                hasDurableReplyRow(input.rows, reply.runId) ||
                hasStoppedTurnRow(input.rows, reply.runId)
            )
    );
    const items: TranscriptItem[] = input.rows.flatMap((row) => {
        if (isDuplicateReplyThinkingRow(row, input.rows, activeReplies)) {
            return [];
        }

        return [{ kind: 'row', row }];
    });

    for (const reply of activeReplies) {
        if ((reply.text?.trim() ?? '').length > 0) {
            items.push({ kind: 'activeReply', reply });
        } else {
            items.push({ kind: 'activeStatus', reply, status: 'thinking' });
        }
    }

    return items
        .map((item, index) => ({ index, item }))
        .sort(
            (left, right) =>
                parseTimestamp(getItemTimestamp(left.item)) -
                    parseTimestamp(getItemTimestamp(right.item)) || left.index - right.index
        )
        .map(({ item }) => item);
}

function hasDurableReplyRow(rows: TranscriptRow[], runId: string) {
    return rows.some(
        (row) =>
            row.kind === 'message' &&
            row.message.senderType === 'agent' &&
            !row.id.startsWith('act_') &&
            getItemRunId({ kind: 'row', row }) === runId
    );
}

function hasStoppedTurnRow(rows: TranscriptRow[], runId: string) {
    return rows.some(
        (row) =>
            row.kind === 'system' &&
            row.systemKind === 'turnStatus' &&
            row.turnStatus.runId === runId
    );
}

function isThinkingRow(row: TranscriptRow) {
    return row.kind === 'system' && row.systemKind === 'thinking';
}

function isDuplicateReplyThinkingRow(
    row: TranscriptRow,
    rows: TranscriptRow[],
    activeReplies: readonly TranscriptActiveReply[]
) {
    if (!isThinkingRow(row)) {
        return false;
    }

    const runId = getItemRunId({ kind: 'row', row });
    const thinkingText = row.thinking.text;

    if (!(runId && thinkingText.trim())) {
        return false;
    }

    const activeReply = activeReplies.find((reply) => reply.runId === runId);

    if (activeReply && isTranscriptTextPrefix(thinkingText, activeReply.text ?? '')) {
        return true;
    }

    return rows.some(
        (candidate) =>
            candidate !== row &&
            isDurableAgentReplyRow(candidate, runId) &&
            isTranscriptTextPrefix(thinkingText, candidate.message.content)
    );
}

function isDurableAgentReplyRow(
    row: TranscriptRow,
    runId: string
): row is Extract<TranscriptRow, { kind: 'message' }> {
    return (
        row.kind === 'message' &&
        row.message.senderType === 'agent' &&
        !row.id.startsWith('act_') &&
        getItemRunId({ kind: 'row', row }) === runId
    );
}

function isTranscriptTextPrefix(prefix: string, value: string) {
    const normalizedPrefix = normalizeTranscriptText(prefix);
    const normalizedValue = normalizeTranscriptText(value);

    return Boolean(normalizedPrefix && normalizedValue.startsWith(normalizedPrefix));
}

function normalizeTranscriptText(value: string) {
    return value.replace(/\s+/g, ' ').trim();
}

export function isActivityBackedMessageRow(row: TranscriptRow) {
    return row.kind === 'message' && row.id.startsWith('act_');
}

function getItemParticipant(item: TranscriptItem): 'agent' | 'system' | 'user' {
    if (item.kind === 'activeReply' || item.kind === 'activeStatus') {
        return 'agent';
    }

    const { row } = item;

    if (row.kind === 'message') {
        return row.message.senderType === 'system'
            ? 'system'
            : row.message.senderType === 'user'
              ? 'user'
              : 'agent';
    }

    if (row.kind === 'tool' || row.kind === 'widget' || row.kind === 'subagent') {
        return row.sessionKey?.trim() || row.actor?.kind === 'agent' ? 'agent' : 'system';
    }

    if (row.systemKind === 'turnStatus') {
        return 'agent';
    }

    if (row.systemKind === 'runtimeNotice') {
        return 'system';
    }

    return 'agent';
}

function getTurnKey(item: TranscriptItem, participant: 'agent' | 'user') {
    return `${participant}:${getItemActorKey(item)}:${getItemSessionKey(item) ?? 'no-session'}`;
}

function getItemActor(item: TranscriptItem): TranscriptActor {
    if (item.kind === 'activeReply' || item.kind === 'activeStatus') {
        return { id: item.reply.agentId, kind: 'agent' };
    }

    if (item.row.kind === 'system' && item.row.systemKind === 'turnStatus') {
        return { id: item.row.turnStatus.agentId, kind: 'agent' };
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
): TranscriptActiveReply | null {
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

export function isStreamingPostMessageRow(row: Extract<TranscriptRow, { kind: 'message' }>) {
    const runtime = row.message.metadata?.runtime;

    return Boolean(
        runtime &&
        typeof runtime === 'object' &&
        !Array.isArray(runtime) &&
        (runtime as Record<string, unknown>).streaming === true
    );
}

function getItemResponseId(item: TranscriptItem) {
    if (item.kind !== 'row') {
        return null;
    }

    return 'responseId' in item.row ? (item.row.responseId ?? null) : null;
}

export function getItemSessionKey(item: TranscriptItem) {
    if (item.kind === 'activeReply' || item.kind === 'activeStatus') {
        return item.reply.sessionKey;
    }

    const { row } = item;

    if (row.kind === 'message') {
        const sessionKey = row.message.sourceSessionKey.trim();
        return sessionKey.length > 0 ? sessionKey : null;
    }

    if (row.kind === 'tool' || row.kind === 'widget' || row.kind === 'subagent') {
        return row.sessionKey;
    }

    if (row.systemKind === 'turnStatus') {
        return row.turnStatus.sessionKey;
    }

    return null;
}

export function getItemTimestamp(item: TranscriptItem) {
    if (item.kind === 'activeReply' || item.kind === 'activeStatus') {
        return item.reply.startedAt;
    }

    const { row } = item;

    if (row.kind === 'message') {
        return row.message.timestamp;
    }

    if (row.kind === 'tool' || row.kind === 'widget' || row.kind === 'subagent') {
        return row.startedAt ?? row.completedAt;
    }

    return row.timestamp;
}

function parseTimestamp(timestamp: string | null) {
    const parsed = timestamp ? Date.parse(timestamp) : Number.NaN;
    return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
}
