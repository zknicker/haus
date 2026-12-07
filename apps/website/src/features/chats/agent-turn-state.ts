import { isTurnStatusItem } from './chat-transcript-agent-segments.tsx';
import type { TranscriptItem } from './chat-transcript-model.ts';
import { getItemSessionKey } from './chat-transcript-model.ts';
import type { TranscriptActiveReply, TranscriptMessageRow } from './transcript-contract.ts';

export function readAgentTurnState(
    items: TranscriptItem[],
    activeReply: TranscriptActiveReply | null,
    lastMessageRow: TranscriptMessageRow | null
) {
    const stopped = activeReply
        ? hasStoppedRun(items, activeReply.runId)
        : items.some(isTurnStatusItem);

    return { active: isActiveTurn(items, activeReply, lastMessageRow), stopped };
}

function isActiveTurn(
    items: TranscriptItem[],
    activeReply: TranscriptActiveReply | null,
    lastMessageRow: TranscriptMessageRow | null
) {
    if (!activeReply || activeReply.completedAt || hasStoppedRun(items, activeReply.runId)) {
        return false;
    }

    if (lastMessageRow && lastMessageRow.message.metadata?.runtime?.streaming !== true) {
        return false;
    }

    return items.some((item) => getItemSessionKey(item) === activeReply.sessionKey);
}

function hasStoppedRun(items: TranscriptItem[], runId: string) {
    return items.some((item) => isTurnStatusItem(item) && item.row.turnStatus.runId === runId);
}
