import * as React from 'react';
import { flushSync } from 'react-dom';
import {
    cancelComposerLayoutMotion,
    captureComposerLayout,
    playComposerLayoutMotion,
} from './composer-layout-motion.ts';

const SINGLE_LINE_HEIGHT_MULTIPLIER = 1.5;

export function useCompactComposerLayout({
    content,
    isForcedExpanded,
}: {
    content: string;
    isForcedExpanded: boolean;
}) {
    const editorSlotRef = React.useRef<HTMLDivElement | null>(null);
    const compactEditorWidthRef = React.useRef<number | null>(null);
    const contentRef = React.useRef(content);
    const isForcedExpandedRef = React.useRef(isForcedExpanded);
    const isExpandedRef = React.useRef(isForcedExpanded);
    const updateRef = React.useRef<
        ((nextContent: string, nextIsForcedExpanded: boolean) => void) | null
    >(null);
    const [isExpanded, setIsExpanded] = React.useState(isForcedExpanded);

    contentRef.current = content;
    isForcedExpandedRef.current = isForcedExpanded;

    React.useEffect(() => {
        let observer: ResizeObserver | null = null;
        let shell: HTMLElement | null = null;
        const frame = requestAnimationFrame(() => {
            const editor = editorSlotRef.current?.querySelector<HTMLElement>('[role="textbox"]');

            if (!editor || typeof ResizeObserver !== 'function') {
                return;
            }
            shell = editor.closest<HTMLElement>('.prompt-input__shell');

            const update = (nextContent: string, nextIsForcedExpanded: boolean) => {
                const current = isExpandedRef.current;

                if (!(current || nextIsForcedExpanded)) {
                    const width = editor.getBoundingClientRect().width;

                    if (width > 0) {
                        compactEditorWidthRef.current = width;
                    }
                }

                const compactWidth = compactEditorWidthRef.current;
                const isMultiline =
                    current && compactWidth
                        ? isComposerEditorMultilineAtWidth(editor, compactWidth)
                        : isComposerEditorMultiline(editor);
                const next = resolveCompactComposerExpansion({
                    hasText: nextContent.length > 0,
                    isForcedExpanded: nextIsForcedExpanded,
                    isMultiline,
                });

                if (next === current) {
                    return;
                }

                const origin = shell ? captureComposerLayout(shell, { isExpanded: current }) : null;
                isExpandedRef.current = next;
                flushSync(() => setIsExpanded(next));
                if (shell && origin) {
                    playComposerLayoutMotion(shell, origin);
                }
            };

            updateRef.current = update;
            observer = new ResizeObserver(() =>
                update(contentRef.current, isForcedExpandedRef.current)
            );
            observer.observe(editor);
            update(contentRef.current, isForcedExpandedRef.current);
        });

        return () => {
            cancelAnimationFrame(frame);
            observer?.disconnect();
            updateRef.current = null;
            if (shell) {
                cancelComposerLayoutMotion(shell);
            }
        };
    }, []);

    React.useEffect(() => {
        const frame = requestAnimationFrame(() => updateRef.current?.(content, isForcedExpanded));

        return () => cancelAnimationFrame(frame);
    }, [content, isForcedExpanded]);

    return {
        editorSlotRef,
        isExpanded,
    };
}

export function resolveCompactComposerExpansion({
    hasText,
    isForcedExpanded,
    isMultiline,
}: {
    hasText: boolean;
    isForcedExpanded: boolean;
    isMultiline: boolean;
}) {
    return isForcedExpanded || (hasText && isMultiline);
}

export function composerEditorHeightIsMultiline({
    height,
    lineHeight,
}: {
    height: number;
    lineHeight: number;
}) {
    // An inline mention chip is slightly taller than the text line. Leave
    // enough headroom for that adornment without mistaking it for a wrap.
    return height > lineHeight * SINGLE_LINE_HEIGHT_MULTIPLIER;
}

function isComposerEditorMultiline(editor: HTMLElement) {
    const lineHeight = Number.parseFloat(getComputedStyle(editor).lineHeight);

    return (
        Number.isFinite(lineHeight) &&
        composerEditorHeightIsMultiline({ height: editor.scrollHeight, lineHeight })
    );
}

function isComposerEditorMultilineAtWidth(editor: HTMLElement, width: number) {
    const previousMaxWidth = editor.style.maxWidth;
    const previousMinWidth = editor.style.minWidth;
    const previousWidth = editor.style.width;

    editor.style.width = `${width}px`;
    editor.style.minWidth = `${width}px`;
    editor.style.maxWidth = `${width}px`;

    try {
        return isComposerEditorMultiline(editor);
    } finally {
        editor.style.width = previousWidth;
        editor.style.minWidth = previousMinWidth;
        editor.style.maxWidth = previousMaxWidth;
    }
}
