import * as React from 'react';
import { MessageScrollerContent } from '../../components/chats/message-scroller.tsx';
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
    /** Content before a row, outside it. Keep the function's identity stable. */
    renderRowLead?: (row: TranscriptRenderRow) => React.ReactNode;
    /** Content inside an Agent turn, under its name. Keep the function's identity stable. */
    renderTurnLead?: (entry: TranscriptTurnEntry, turn: { continues: boolean }) => React.ReactNode;
    trailingContent?: React.ReactNode;
    /** Message ids that always open a new turn, so a row lead can sit before them. Keep its identity stable. */
    turnBreaks?: ReadonlySet<string>;
}

export function ChatTranscriptPresentation({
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
    leadingContent?: React.ReactNode;
    renderContext: TranscriptRenderContextValue;
    /** Receives the render window, for a caller that reveals a message outside it. */
    renderWindowRef?: React.RefObject<TranscriptRenderWindowHandle | null>;
    rows: TranscriptRow[];
    scrollContentRef?: React.RefObject<HTMLDivElement | null>;
}) {
    const entries = React.useMemo(
        () => buildBrokenTranscriptEntries(rows, turnBreaks),
        [rows, turnBreaks]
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
                {/* Rows carry their own stock py; the stack adds no extra gap
                    so adjacent turns sit Raft-tight. */}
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

/** Transcript entries, with a person's merged messages split before each message in `turnBreaks`. */
export function buildBrokenTranscriptEntries(
    rows: TranscriptRow[],
    turnBreaks: ReadonlySet<string> | undefined
) {
    const entries = buildTranscriptEntries({ rows });
    return turnBreaks && turnBreaks.size > 0
        ? entries.flatMap((entry) => splitUserTurn(entry, turnBreaks))
        : entries;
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
