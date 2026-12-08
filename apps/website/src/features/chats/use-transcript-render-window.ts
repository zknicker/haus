import * as React from 'react';
import { getRememberedChatScrollPosition } from './chat-scroll-position-memory.tsx';
import type { TranscriptRenderRow } from './chat-transcript-row-model.ts';
import {
    createTranscriptRenderWindow,
    type TranscriptRenderWindow,
    type TranscriptWindowAnchor,
} from './transcript-render-window.ts';

export interface TranscriptRenderWindowHandle {
    renderMessage(messageId: string): boolean;
}

export function useTranscriptRenderWindow(
    rows: readonly TranscriptRenderRow[],
    chatId: string | undefined,
    handleRef?: React.RefObject<TranscriptRenderWindowHandle | null>
): TranscriptRenderWindow {
    const [renderWindow] = React.useState(createTranscriptRenderWindow);
    renderWindow.admit(rows, getOpeningAnchor(chatId), getViewportHeight());
    const rowsRef = React.useRef(rows);

    React.useLayoutEffect(() => {
        rowsRef.current = rows;
    }, [rows]);

    React.useLayoutEffect(() => {
        if (!handleRef) {
            return;
        }
        handleRef.current = {
            renderMessage: (messageId) =>
                renderWindow.renderAroundMessage(rowsRef.current, messageId, getViewportHeight()),
        };
        return () => {
            handleRef.current = null;
        };
    }, [handleRef, renderWindow]);

    React.useEffect(() => {
        renderWindow.connect();
        return () => renderWindow.disconnect();
    }, [renderWindow]);

    return renderWindow;
}

function getViewportHeight() {
    return typeof window === 'undefined' ? 0 : window.innerHeight;
}

function getOpeningAnchor(chatId: string | undefined): TranscriptWindowAnchor {
    const position = chatId ? getRememberedChatScrollPosition(chatId) : undefined;
    return position?.atEnd === false ? { kind: 'row', rowId: position.messageId } : { kind: 'end' };
}
