import * as React from 'react';
import { MessageScrollerContent } from '../../components/chats/message-scroller.tsx';
import type { CaptainPost } from '../../hooks/servers/use-captain-posts.ts';
import { groupCaptainExchanges } from './captain-exchanges.ts';
import { getTranscriptItemKey } from './chat-transcript-item-utils.ts';
import {
    buildTranscriptEntries,
    type TranscriptEntry,
    type TranscriptItem,
    type TranscriptRow,
    type TranscriptTurnEntry,
} from './chat-transcript-model.ts';
import {
    type TranscriptRenderContextValue,
    TranscriptRenderProvider,
} from './chat-transcript-render-context.tsx';
import {
    buildTranscriptRenderRows,
    computeStableTranscriptRenderRows,
    type StableTranscriptRenderRowsState,
    type TranscriptRenderRow,
} from './chat-transcript-row-model.ts';
import { TranscriptRowSlot } from './chat-transcript-row-slot.tsx';
import {
    type TranscriptRenderWindowHandle,
    useTranscriptRenderWindow,
} from './use-transcript-render-window.ts';

export interface TranscriptLeadSlots {
    renderRowLead?: (row: TranscriptRenderRow) => React.ReactNode;
    renderTurnLead?: (entry: TranscriptTurnEntry, turn: { continues: boolean }) => React.ReactNode;
    trailingContent?: React.ReactNode;
    turnBreaks?: ReadonlySet<string>;
}

export function ChatTranscriptPresentation({
    captainPosts,
    leadingContent,
    renderContext,
    renderRowLead,
    renderTurnLead,
    renderWindowRef,
    rows,
    scrollContentRef,
    trailingContent,
    turnBreaks,
}: TranscriptLeadSlots & {
    captainPosts?: readonly CaptainPost[];
    leadingContent?: React.ReactNode;
    renderContext: TranscriptRenderContextValue;
    renderWindowRef?: React.RefObject<TranscriptRenderWindowHandle | null>;
    rows: TranscriptRow[];
    scrollContentRef?: React.RefObject<HTMLDivElement | null>;
}) {
    const { ownerAgentId } = renderContext;
    const entries = React.useMemo(
        () => buildBrokenTranscriptEntries(rows, turnBreaks, { ownerAgentId, posts: captainPosts }),
        [captainPosts, ownerAgentId, rows, turnBreaks]
    );
    const rawTranscriptRows = React.useMemo(
        () => buildTranscriptRenderRows(entries, renderContext.hiddenCount),
        [entries, renderContext.hiddenCount]
    );
    const transcriptRows = useStableTranscriptRenderRows(rawTranscriptRows);
    const renderWindow = useTranscriptRenderWindow(
        transcriptRows,
        renderContext.chatId,
        renderWindowRef
    );
    const context = React.useMemo(
        () => (renderTurnLead ? { ...renderContext, renderTurnLead } : renderContext),
        [renderContext, renderTurnLead]
    );

    return (
        <TranscriptRenderProvider value={context}>
            <div className="relative min-h-full w-full">
                <MessageScrollerContent className="w-full gap-0" ref={scrollContentRef}>
                    {leadingContent}
                    {transcriptRows.map((row) =>
                        row.kind === 'hiddenCount' && renderContext.hiddenCount === 0 ? null : (
                            <React.Fragment key={row.id}>
                                {renderRowLead?.(row)}
                                <TranscriptRowSlot
                                    key={row.id}
                                    renderWindow={renderWindow}
                                    row={row}
                                />
                            </React.Fragment>
                        )
                    )}
                    {trailingContent}
                </MessageScrollerContent>
            </div>
        </TranscriptRenderProvider>
    );
}

export function buildBrokenTranscriptEntries(
    rows: TranscriptRow[],
    turnBreaks: ReadonlySet<string> | undefined,
    { ownerAgentId, posts }: { ownerAgentId?: string; posts?: readonly CaptainPost[] } = {}
) {
    const entries = buildTranscriptEntries({ rows });
    const broken =
        turnBreaks && turnBreaks.size > 0
            ? entries.flatMap((entry) => splitUserTurn(entry, turnBreaks))
            : entries;
    return posts && ownerAgentId ? groupCaptainExchanges(broken, { ownerAgentId, posts }) : broken;
}

function splitUserTurn(entry: TranscriptEntry, turnBreaks: ReadonlySet<string>) {
    if (entry.kind !== 'turn' || entry.participant !== 'user' || entry.items.length < 2) {
        return [entry];
    }
    const parts: TranscriptTurnEntry[] = [];
    for (const item of entry.items) {
        const last = parts.at(-1);
        if (last && !(item.kind === 'row' && turnBreaks.has(item.row.id))) {
            last.items.push(item);
        } else {
            parts.push(
                last
                    ? {
                          ...entry,
                          continuesPrevious: false,
                          id: getTranscriptItemKey(item),
                          items: [item],
                          timestamp: itemTimestamp(item) ?? entry.timestamp,
                      }
                    : { ...entry, items: [item] }
            );
        }
    }
    const split: TranscriptEntry[] = parts.length === 1 ? [entry] : parts;
    return split;
}

function itemTimestamp(item: TranscriptItem) {
    return item.kind === 'row' && item.row.kind === 'message' ? item.row.message.timestamp : null;
}

function useStableTranscriptRenderRows(rows: ReturnType<typeof buildTranscriptRenderRows>) {
    const stateRef = React.useRef<StableTranscriptRenderRowsState>({
        byId: new Map(),
        result: [],
    });

    return React.useMemo(() => {
        const nextState = computeStableTranscriptRenderRows(rows, stateRef.current);
        stateRef.current = nextState;
        return nextState.result;
    }, [rows]);
}
