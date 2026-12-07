import { isAssistantNarrationItem } from './chat-transcript-activity-utils.ts';
import type { AgentItemSegment } from './chat-transcript-item-utils.ts';
import type { TranscriptItem } from './chat-transcript-model.ts';
import { getItemRunId, isActivityBackedMessageRow } from './chat-transcript-model.ts';

export function filterPaneSegments(
    segments: AgentItemSegment[],
    repliedRunIds: ReadonlySet<string> = new Set()
) {
    const entryRepliedRunIds = new Set(
        segments.flatMap((segment) =>
            segment.kind === 'item' && isFinalReplyItem(segment.item)
                ? [getItemRunId(segment.item)]
                : []
        )
    );
    const lastNarrationKeyByRun = new Map<string | null, string>();

    for (const segment of segments) {
        if (segment.kind === 'item' && isNarrationItem(segment.item)) {
            lastNarrationKeyByRun.set(getItemRunId(segment.item), segment.key);
        }
    }

    const isStaleNarration = (runId: string | null, key: string) =>
        entryRepliedRunIds.has(runId) ||
        (runId !== null && repliedRunIds.has(runId)) ||
        lastNarrationKeyByRun.get(runId) !== key;

    return segments.flatMap((segment) => {
        if (segment.kind === 'activity') {
            return paneActivitySegments(segment);
        }
        if (segment.item.kind === 'activeStatus') {
            return [];
        }
        if (!isNarrationItem(segment.item)) {
            return [segment];
        }

        const runId = getItemRunId(segment.item);

        return isStaleNarration(runId, segment.key)
            ? []
            : [{ ...segment, key: `narration:${runId ?? segment.key}` } satisfies AgentItemSegment];
    });
}

export function isWorkspaceChangesItem(item: TranscriptItem) {
    return (
        item.kind === 'row' &&
        item.row.kind === 'tool' &&
        item.row.toolCall.name === 'workspace_changes'
    );
}

function paneActivitySegments(segment: Extract<AgentItemSegment, { kind: 'activity' }>) {
    const clarifications = segment.items.filter(isClarificationItem);
    const fileChangeSegments = segment.items.filter(isWorkspaceChangesItem).map(
        (item, index) =>
            ({
                item,
                key: item.kind === 'row' ? item.row.id : `${segment.key}:files:${String(index)}`,
                kind: 'item',
            }) satisfies AgentItemSegment
    );
    const clarificationSegments =
        clarifications.length > 0
            ? [{ ...segment, items: clarifications, key: `${segment.key}:clarify` }]
            : [];

    return [...clarificationSegments, ...fileChangeSegments] satisfies AgentItemSegment[];
}

function isNarrationItem(item: TranscriptItem) {
    return (
        isAssistantNarrationItem(item) ||
        (item.kind === 'row' &&
            item.row.kind === 'message' &&
            item.row.message.senderType === 'agent' &&
            isActivityBackedMessageRow(item.row))
    );
}

function isFinalReplyItem(item: TranscriptItem) {
    if (item.kind === 'activeReply') {
        return true;
    }

    return (
        item.kind === 'row' &&
        item.row.kind === 'message' &&
        item.row.message.senderType === 'agent' &&
        !isActivityBackedMessageRow(item.row)
    );
}

function isClarificationItem(item: TranscriptItem) {
    return item.kind === 'row' && item.row.kind === 'tool' && Boolean(item.row.clarification);
}
