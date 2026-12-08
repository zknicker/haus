import * as React from 'react';
import { useMessageScrollerVisibility } from '../../../components/chats/message-scroller.tsx';
import { useTabPresence } from '../../../hooks/desktop-tabs/tab-presence.ts';
import {
    getHighestVisibleSequence,
    getTranscriptEntrySequences,
} from '../../chats/chat-read-visibility.ts';
import {
    buildBrokenTranscriptEntries,
    ChatTranscriptPresentation,
    type TranscriptLeadSlots,
} from '../../chats/chat-transcript.tsx';
import type { TranscriptRenderWindowHandle } from '../../chats/use-transcript-render-window.ts';
import { ChatSendScroll } from './chat-send-scroll.tsx';
import type { ChatTranscriptInput } from './chat-transcript-input.ts';
import { useChatTranscript } from './use-chat-transcript.tsx';

export { useChatTranscript } from './use-chat-transcript.tsx';

export function ChatTranscript({
    leadingContent,
    onVisibleSequenceChange,
    renderRowLead,
    renderTurnLead,
    renderWindowRef,
    scrollContentRef,
    trailingContent,
    turnBreaks,
    ...input
}: ChatTranscriptInput &
    TranscriptLeadSlots & {
        leadingContent?: React.ReactNode;
        onVisibleSequenceChange?: (sequence: number | undefined) => void;
        renderWindowRef?: React.RefObject<TranscriptRenderWindowHandle | null>;
        scrollContentRef?: React.RefObject<HTMLDivElement | null>;
    }) {
    const { downloadError, renderContext, rows } = useChatTranscript(input);
    const transcriptEntries = React.useMemo(
        () => buildBrokenTranscriptEntries(rows, turnBreaks),
        [rows, turnBreaks]
    );
    const sequenceByEntryId = React.useMemo(
        () => getTranscriptEntrySequences(transcriptEntries, input.messages ?? []),
        [input.messages, transcriptEntries]
    );

    if (!input.messages) {
        return null;
    }

    return (
        <>
            {onVisibleSequenceChange ? (
                <VisibleSequenceReporter
                    onChange={onVisibleSequenceChange}
                    sequenceByEntryId={sequenceByEntryId}
                />
            ) : null}
            <ChatTranscriptPresentation
                leadingContent={
                    <>
                        {leadingContent}
                        {downloadError ? (
                            <p className="text-danger px-2 text-sm">{downloadError}</p>
                        ) : null}
                    </>
                }
                renderContext={renderContext}
                renderRowLead={renderRowLead}
                renderTurnLead={renderTurnLead}
                renderWindowRef={renderWindowRef}
                rows={rows}
                scrollContentRef={scrollContentRef}
                trailingContent={trailingContent}
                turnBreaks={turnBreaks}
            />
            <ChatSendScroll messages={input.pendingMessages} />
        </>
    );
}

/**
 * Reports the highest visible sequence while the chat is shown. A hidden kept
 * chat view (`KeptChatViews`) unsubscribes, which disconnects the scroller's
 * visibility observer, and reports nothing; a reveal subscribes afresh.
 */
function VisibleSequenceReporter(props: {
    onChange: (sequence: number | undefined) => void;
    sequenceByEntryId: ReturnType<typeof getTranscriptEntrySequences>;
}) {
    return useTabPresence().shown ? <ShownVisibleSequenceReporter {...props} /> : null;
}

/**
 * Its own component, so the scroller's visibility store (which changes as rows
 * scroll in and out) re-renders only this, never the transcript rows.
 */
function ShownVisibleSequenceReporter({
    onChange,
    sequenceByEntryId,
}: {
    onChange: (sequence: number | undefined) => void;
    sequenceByEntryId: ReturnType<typeof getTranscriptEntrySequences>;
}) {
    const visibility = useMessageScrollerVisibility();
    const visibleSequence = getHighestVisibleSequence(
        visibility.visibleMessageIds,
        sequenceByEntryId
    );
    React.useEffect(() => {
        onChange(visibleSequence);
    }, [onChange, visibleSequence]);
    React.useEffect(() => () => onChange(undefined), [onChange]);
    return null;
}
