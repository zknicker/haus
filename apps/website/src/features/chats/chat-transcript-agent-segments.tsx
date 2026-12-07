import { AlertCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { AssistantReplyBody } from './assistant-reply-body.tsx';
import {
    getAssistantNarrationText,
    isAssistantNarrationItem,
} from './chat-transcript-activity-utils.ts';
import {
    ChatTranscriptActivity,
    ChatTranscriptActivityGroup,
} from './chat-transcript-activity.tsx';
import type { AgentItemSegment } from './chat-transcript-item-utils.ts';
import type { TranscriptItem, TranscriptRow } from './chat-transcript-model.ts';
import {
    getItemRunId,
    isActivityBackedMessageRow,
    isStreamingPostMessageRow,
} from './chat-transcript-model.ts';
import { InlineReplyMessageSurface } from './inline-reply-action.tsx';
import { AgentWidget } from './legacy-widget-row.tsx';
import { isWorkspaceChangesItem } from './pane-segments.ts';
import type { TranscriptActiveReply } from './transcript-contract.ts';
import { WorkspaceChangesChip } from './workspace-changes-chip.tsx';

export type TurnStatusItem = Extract<TranscriptItem, { kind: 'row' }> & {
    row: Extract<TranscriptRow, { kind: 'system'; systemKind: 'turnStatus' }>;
};

export function AgentTurnSegment({
    chatId,
    currentSessionKey,
    defaultOpenWorkGroups,
    revealNarration = false,
    segment,
    turnActive,
    turnCompletedAt,
    turnStopped,
    turnStartedAt,
}: {
    chatId?: string;
    currentSessionKey?: string | null;
    defaultOpenWorkGroups: boolean;
    revealNarration?: boolean;
    segment: AgentItemSegment;
    turnActive: boolean;
    turnCompletedAt: string | null;
    turnStopped: boolean;
    turnStartedAt?: string | null;
}) {
    if (segment.kind === 'activity') {
        return (
            <ChatTranscriptActivityGroup
                chatId={chatId}
                currentSessionKey={currentSessionKey}
                defaultOpen={defaultOpenWorkGroups}
                items={segment.items}
                showDurationHeader={false}
                turnActive={turnActive}
                turnCompletedAt={turnCompletedAt}
                turnStartedAt={turnStartedAt}
                turnStopped={turnStopped}
            />
        );
    }

    return (
        <AgentTurnItem
            chatId={chatId}
            currentSessionKey={currentSessionKey}
            item={segment.item}
            revealNarration={revealNarration}
        />
    );
}

export function isTurnStatusItem(item: TranscriptItem): item is TurnStatusItem {
    return (
        item.kind === 'row' && item.row.kind === 'system' && item.row.systemKind === 'turnStatus'
    );
}

export function getActiveReplyDisplayText(text: string) {
    return text.trimStart().trimEnd();
}

function AgentTurnItem({
    chatId,
    currentSessionKey,
    item,
    revealNarration = false,
}: {
    chatId?: string;
    currentSessionKey?: string | null;
    item: TranscriptItem;
    revealNarration?: boolean;
}) {
    if (item.kind === 'activeReply') {
        return (
            <AssistantReplyBody
                content={getActiveReplyDisplayText(item.reply.text ?? '')}
                revealKey={item.reply.runId}
                revealText={isStreamingActiveReply(item.reply)}
                slotKey={item.reply.runId}
            />
        );
    }

    if (item.kind === 'activeStatus') {
        return null;
    }

    if (isAssistantNarrationItem(item)) {
        return <AssistantNarrationText item={item} />;
    }

    if (item.kind === 'row' && item.row.kind === 'message') {
        const row = item.row;
        if (revealNarration && isStreamingPostRow(row)) {
            return (
                <AssistantReplyBody
                    content={getActiveReplyDisplayText(row.message.content)}
                    messageId={row.message.id}
                    revealKey={row.id}
                    revealText
                    slotKey={getItemRunId(item) ?? row.id}
                />
            );
        }

        const narration = revealNarration && isActivityBackedMessageRow(row);

        return (
            <InlineReplyMessageSurface row={row}>
                <AssistantReplyBody
                    message={row.message}
                    {...(narration
                        ? {
                              revealKey: row.id,
                              revealText: true,
                              slotKey: getItemRunId(item) ?? row.id,
                          }
                        : {})}
                />
            </InlineReplyMessageSurface>
        );
    }

    if (item.kind === 'row' && item.row.kind === 'widget') {
        return <AgentWidget row={item.row} />;
    }

    if (item.kind === 'row' && item.row.kind === 'tool' && isWorkspaceChangesItem(item)) {
        return <WorkspaceChangesChip chatId={chatId} row={item.row} />;
    }

    if (isTurnStatusItem(item)) {
        return <AgentTurnStatus item={item} />;
    }

    return (
        <ChatTranscriptActivity chatId={chatId} currentSessionKey={currentSessionKey} item={item} />
    );
}

function AssistantNarrationText({ item }: { item: TranscriptItem }) {
    const text = getAssistantNarrationText(item);

    return text ? (
        <div className="text-foreground max-w-[46rem] min-w-0 text-base [overflow-wrap:anywhere] break-words whitespace-pre-wrap">
            {text}
        </div>
    ) : null;
}

function AgentTurnStatus({ item }: { item: TurnStatusItem }) {
    return (
        <p className="text-muted max-w-[34rem] pl-0.5 text-sm leading-5">
            <Icon
                aria-hidden
                className="mr-1.5 inline-block size-3.5 shrink-0 align-[-0.2em]"
                icon={AlertCircleIcon}
                strokeWidth={2}
            />
            <span className="font-medium">{item.row.turnStatus.text}</span>
        </p>
    );
}

function isStreamingActiveReply(reply: TranscriptActiveReply) {
    return !reply.completedAt;
}

function isStreamingPostRow(row: Extract<TranscriptRow, { kind: 'message' }>) {
    return row.message.senderType === 'agent' && isStreamingPostMessageRow(row);
}
