import type { TranscriptActiveReply, TranscriptRow } from './transcript-contract.ts';

export type TranscriptItem =
    | { kind: 'activeReply'; reply: TranscriptActiveReply }
    | { kind: 'activeStatus'; reply: TranscriptActiveReply; status: 'thinking' }
    | { kind: 'row'; row: TranscriptRow };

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

export function isActivityBackedMessageRow(row: TranscriptRow) {
    return row.kind === 'message' && row.id.startsWith('act_');
}

export function getItemParticipant(item: TranscriptItem) {
    if (item.kind === 'activeReply' || item.kind === 'activeStatus') {
        return 'agent' satisfies 'agent' | 'system' | 'user';
    }

    const { row } = item;

    if (row.kind === 'message') {
        return (
            row.message.senderType === 'system'
                ? 'system'
                : row.message.senderType === 'user'
                  ? 'user'
                  : 'agent'
        ) satisfies 'agent' | 'system' | 'user';
    }

    if (row.kind === 'tool' || row.kind === 'widget' || row.kind === 'subagent') {
        return (
            row.sessionKey?.trim() || row.actor?.kind === 'agent' ? 'agent' : 'system'
        ) satisfies 'agent' | 'system' | 'user';
    }

    if (row.systemKind === 'turnStatus') {
        return 'agent' satisfies 'agent' | 'system' | 'user';
    }

    if (row.systemKind === 'runtimeNotice') {
        return 'system' satisfies 'agent' | 'system' | 'user';
    }

    return 'agent' satisfies 'agent' | 'system' | 'user';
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

export function getItemResponseId(item: TranscriptItem) {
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

export function parseTimestamp(timestamp: string | null) {
    const parsed = timestamp ? Date.parse(timestamp) : Number.NaN;
    return Number.isNaN(parsed) ? Number.MAX_SAFE_INTEGER : parsed;
}
