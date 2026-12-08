import { ChatTranscriptActivity } from './chat-transcript-activity.tsx';
import { AgentTurn } from './chat-transcript-agent-turn.tsx';
import type { ConversationMessageLayout, TranscriptEntry } from './chat-transcript-model.ts';
import type { SessionNoticeRow } from './chat-transcript-row-model.ts';
import { RuntimeNoticeEntry } from './chat-transcript-system-step.tsx';
import { UserTurn } from './chat-transcript-user-turn.tsx';
import { SystemMessageEntry } from './system-message-entry.tsx';
import type { TranscriptActiveReply } from './transcript-contract.ts';

/**
 * One transcript entry as a messaging row: an Agent's turn at the start edge,
 * a person's at the end edge, and system lines centred between them.
 */
export function TranscriptEntryView({
    activeReply,
    chatId,
    conversationLayout,
    currentSessionKey,
    defaultOpenWorkGroups = false,
    entry,
    followsAuthor = false,
    sharesQuote = false,
    sessionNotice = null,
    turnStartedAt,
}: {
    activeReply: TranscriptActiveReply | null;
    chatId?: string;
    conversationLayout: ConversationMessageLayout;
    currentSessionKey?: string | null;
    defaultOpenWorkGroups?: boolean;
    entry: TranscriptEntry;
    followsAuthor?: boolean;
    sharesQuote?: boolean;
    sessionNotice?: SessionNoticeRow | null;
    turnStartedAt?: string | null;
}) {
    if (entry.kind === 'system') {
        if (entry.item.kind === 'row' && entry.item.row.kind === 'message') {
            return <SystemMessageEntry row={entry.item.row} />;
        }
        if (
            entry.item.kind === 'row' &&
            entry.item.row.kind === 'system' &&
            entry.item.row.systemKind === 'runtimeNotice'
        ) {
            return <RuntimeNoticeEntry row={entry.item.row} />;
        }

        return (
            <div className="mt-4 w-full px-3 py-2.5">
                <ChatTranscriptActivity
                    chatId={chatId}
                    currentSessionKey={currentSessionKey}
                    item={entry.item}
                />
            </div>
        );
    }

    if (entry.participant === 'user') {
        return (
            <UserTurn
                entry={entry}
                followsAuthor={followsAuthor}
                layout={conversationLayout}
                sharesQuote={sharesQuote}
            />
        );
    }

    return (
        <AgentTurn
            activeReply={activeReply}
            chatId={chatId}
            currentSessionKey={currentSessionKey}
            defaultOpenWorkGroups={defaultOpenWorkGroups}
            entry={entry}
            followsAuthor={followsAuthor}
            sharesQuote={sharesQuote}
            layout={conversationLayout}
            sessionNotice={sessionNotice}
            turnStartedAt={turnStartedAt}
        />
    );
}
