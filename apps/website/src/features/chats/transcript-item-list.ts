import type { TranscriptActiveReply, TranscriptRow } from './transcript-contract.ts';
import {
    getItemRunId,
    getItemTimestamp,
    parseTimestamp,
    type TranscriptItem,
} from './transcript-items.ts';

export function buildTranscriptItems(input: {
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
