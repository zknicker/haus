import * as React from 'react';
import { MessageScrollerItem } from '../../components/chats/message-scroller.tsx';
import {
    getEstimatedTranscriptRowSize,
    type TranscriptRenderRow,
} from './chat-transcript-row-model.ts';
import { TranscriptRenderRowItem } from './chat-transcript-rows.tsx';
import type { TranscriptRenderWindow } from './transcript-render-window.ts';

export const TranscriptRowSlot = React.memo(function TranscriptRowSlot({
    renderWindow,
    row,
}: {
    renderWindow: TranscriptRenderWindow;
    row: TranscriptRenderRow;
}) {
    const rendered = React.useSyncExternalStore(
        renderWindow.subscribe,
        () => renderWindow.isRendered(row),
        () => true
    );
    const placeholderRef = React.useRef<HTMLDivElement | null>(null);
    const observe = React.useCallback(
        (element: HTMLDivElement | null) => {
            if (placeholderRef.current) {
                renderWindow.unobserve(placeholderRef.current);
            }
            placeholderRef.current = element;
            if (element) {
                renderWindow.observe(element, row);
            }
        },
        [renderWindow, row]
    );
    const placeholderStyle = React.useMemo<React.CSSProperties>(
        () => ({ height: getEstimatedTranscriptRowSize(row), overflowAnchor: 'none' }),
        [row]
    );

    return (
        <MessageScrollerItem
            className="[overflow-clip-margin:2rem]"
            data-answers-previous={
                (rendered && row.kind === 'entry' && row.answersPrevious) || undefined
            }
            data-transcript-placeholder={rendered ? undefined : row.id}
            messageId={rendered && row.kind === 'entry' ? row.id : undefined}
            ref={rendered ? undefined : observe}
            style={rendered ? undefined : placeholderStyle}
        >
            {rendered ? <TranscriptRenderRowItem row={row} /> : null}
        </MessageScrollerItem>
    );
});
