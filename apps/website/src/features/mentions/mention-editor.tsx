import { baseKeymap } from 'prosemirror-commands';
import { history } from 'prosemirror-history';
import { keymap } from 'prosemirror-keymap';
import { AllSelection, EditorState, TextSelection } from 'prosemirror-state';
import { EditorView } from 'prosemirror-view';
import * as React from 'react';
import { useInFocusedPane } from '../../hooks/desktop-panes/use-focused-pane.ts';
import { isSelectAllShortcut } from '../../lib/select-all.ts';
import { cn } from '../../lib/utils.ts';
import { contentToDoc, mentionSchema } from './mention-document.ts';
import {
    deleteMentionBeforeCaret,
    getActiveQuery,
    handleLineBreakKeyDown,
    insertMentionOption,
} from './mention-editor-commands.ts';
import { serializeMentionDoc } from './mention-editor-serialization.ts';
import { createMentionNodeView } from './mention-node-view.tsx';

export { isMentionEditorLineBreakShortcut } from './mention-editor-commands.ts';
import type { ActiveMentionQuery, Mention, MentionOption } from './mention-types.ts';

export interface MentionEditorHandle {
    focus: () => void;
    insertMention: (option: MentionOption) => void;
}

export function MentionEditor({
    ariaLabel,
    autoFocus = false,
    className,
    disabled = false,
    id,
    name,
    onActiveQueryChange,
    onChange,
    onFocus,
    onKeyDown,
    placeholder,
    mentions = [],
    ref,
    value,
}: {
    ariaLabel: string;
    autoFocus?: boolean;
    className?: string;
    disabled?: boolean;
    id?: string;
    name: string;
    onActiveQueryChange: (query: ActiveMentionQuery | null) => void;
    onChange: (content: string, mentions: Mention[]) => void;
    onFocus?: () => void;
    onKeyDown: (event: KeyboardEvent) => boolean;
    placeholder?: string;
    mentions?: readonly Mention[];
    ref?: React.Ref<MentionEditorHandle>;
    value: string;
}) {
    const editorRef = React.useRef<HTMLDivElement | null>(null);
    const contentRef = React.useRef({ mentions, value });
    contentRef.current = { mentions, value };
    const onActiveQueryChangeRef = React.useRef(onActiveQueryChange);
    const onChangeRef = React.useRef(onChange);
    const onFocusRef = React.useRef(onFocus);
    const onKeyDownRef = React.useRef(onKeyDown);
    const viewRef = React.useRef<EditorView | null>(null);
    const valueRef = React.useRef(value);
    const disabledRef = React.useRef(disabled);
    const ariaLabelRef = React.useRef(ariaLabel);
    const inFocusedPane = useInFocusedPane();
    const inFocusedPaneRef = React.useRef(inFocusedPane);

    React.useImperativeHandle(
        ref,
        () => ({
            focus() {
                viewRef.current?.focus();
            },
            insertMention(option) {
                insertMentionOption(viewRef.current, option);
            },
        }),
        []
    );

    React.useEffect(() => {
        onActiveQueryChangeRef.current = onActiveQueryChange;
        onChangeRef.current = onChange;
        onFocusRef.current = onFocus;
        onKeyDownRef.current = onKeyDown;
        inFocusedPaneRef.current = inFocusedPane;
    }, [inFocusedPane, onActiveQueryChange, onChange, onFocus, onKeyDown]);

    React.useEffect(() => {
        ariaLabelRef.current = ariaLabel;
        disabledRef.current = disabled;
        viewRef.current?.setProps({
            attributes: mentionEditorAttributes({ ariaLabel, disabled, id }),
            editable: () => !disabledRef.current,
        });
    }, [ariaLabel, disabled, id]);

    React.useEffect(() => {
        const element = editorRef.current;
        if (!element) {
            return;
        }

        let focusFrame: number | null = null;
        const view = new EditorView(element, {
            attributes: mentionEditorAttributes({
                ariaLabel: ariaLabelRef.current,
                disabled: disabledRef.current,
                id,
            }),
            dispatchTransaction(transaction) {
                const nextState = view.state.apply(transaction);

                view.updateState(nextState);

                const serialized = serializeMentionDoc(nextState.doc);
                valueRef.current = serialized.content;
                onChangeRef.current(serialized.content, serialized.mentions);
                onActiveQueryChangeRef.current(
                    getActiveQuery(nextState.doc, nextState.selection.from)
                );
            },
            editable: () => !disabledRef.current,
            handleDOMEvents: {
                blur: (view) => {
                    onActiveQueryChangeRef.current(
                        getActiveQuery(view.state.doc, view.state.selection.from)
                    );
                    return false;
                },
                focus: (view) => {
                    onFocusRef.current?.();
                    onActiveQueryChangeRef.current(
                        getActiveQuery(view.state.doc, view.state.selection.from)
                    );
                    return false;
                },
                keydown: (view, event) => {
                    if (isSelectAllShortcut(event)) {
                        event.preventDefault();
                        event.stopPropagation();
                        view.dispatch(view.state.tr.setSelection(new AllSelection(view.state.doc)));
                        return true;
                    }

                    if (handleLineBreakKeyDown(view, event)) {
                        return true;
                    }

                    return onKeyDownRef.current(event);
                },
            },
            nodeViews: {
                mention: (node) => createMentionNodeView(node),
            },
            state: EditorState.create({
                doc: contentToDoc(contentRef.current.value, contentRef.current.mentions),
                plugins: [
                    history(),
                    keymap({ Backspace: deleteMentionBeforeCaret }),
                    keymap(baseKeymap),
                ],
                schema: mentionSchema,
            }),
        });

        viewRef.current = view;
        onActiveQueryChangeRef.current(getActiveQuery(view.state.doc, view.state.selection.from));
        if (autoFocus && !disabledRef.current) {
            focusFrame = requestAnimationFrame(() => {
                if (inFocusedPaneRef.current()) {
                    view.focus();
                }
            });
        }

        return () => {
            if (focusFrame !== null) {
                cancelAnimationFrame(focusFrame);
            }
            view.destroy();
            viewRef.current = null;
        };
    }, [autoFocus, id]);

    React.useEffect(() => {
        const view = viewRef.current;

        if (!view || value === valueRef.current) {
            return;
        }

        const doc = contentToDoc(value, mentions);
        const transaction = view.state.tr.replaceWith(0, view.state.doc.content.size, doc.content);

        transaction.setSelection(TextSelection.atEnd(transaction.doc));
        view.dispatch(transaction);
    }, [mentions, value]);

    return (
        <div className={cn('relative', className)}>
            {value.length === 0 && placeholder ? (
                <div className="mention-editor__placeholder text-muted pointer-events-none absolute inset-x-3 top-2 truncate text-base">
                    {placeholder}
                </div>
            ) : null}
            <input name={name} type="hidden" value={value} />
            <div ref={editorRef} />
        </div>
    );
}

function mentionEditorAttributes({
    ariaLabel,
    disabled,
    id,
}: {
    ariaLabel: string;
    disabled: boolean;
    id?: string;
}) {
    return {
        'aria-disabled': String(disabled),
        'aria-label': ariaLabel,
        class: cn(
            'min-h-0 px-3 pt-2 pb-0 text-base break-words whitespace-pre-wrap outline-none',
            disabled && 'pointer-events-none'
        ),
        id: id ?? '',
        role: 'textbox',
    };
}
