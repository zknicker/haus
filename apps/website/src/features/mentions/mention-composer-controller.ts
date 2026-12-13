import * as React from 'react';
import type { MentionComposerScaffold } from './mention-composer-scaffold.ts';
import type { MentionEditorHandle } from './mention-editor.tsx';
import type { ActiveMentionQuery, Mention, MentionOption } from './mention-types.ts';
import { selectVisibleOptions } from './mention-visible-options.ts';

export interface MentionComposerState {
    activeIndex: number;
    editorRef: React.RefObject<MentionEditorHandle | null>;
    focusTextEditor: () => void;
    handleKeyDown: (event: KeyboardEvent) => boolean;
    handleMentionSelect: (option: MentionOption) => void;
    handleTextChange: (content: string, mentions: Mention[]) => void;
    hasQuery: boolean;
    isPathSearchActive: boolean;
    isPathSearchLoading: boolean;
    mentions: Mention[];
    onActiveQueryChange: (query: ActiveMentionQuery | null) => void;
    options: MentionOption[];
    prefetchMentionOptions: () => void;
    value: string;
}

export function useMentionComposerController({
    content,
    mentionOptionsState,
    onMentionsChange,
    onSubmit,
    onTextChange,
    prefetchMentionOptions,
    scaffold,
}: {
    content: string;
    mentionOptionsState: {
        isPathSearchActive: boolean;
        isPathSearchLoading: boolean;
        options: MentionOption[];
    };
    onMentionsChange?: (mentions: Mention[]) => void;
    onSubmit?: () => void;
    onTextChange: (content: string) => void;
    prefetchMentionOptions: () => void;
    scaffold: MentionComposerScaffold;
}) {
    const editorRef = React.useRef<MentionEditorHandle | null>(null);
    const dismissedQueryRef = React.useRef<ActiveMentionQuery | null>(null);
    const [activeIndex, setActiveIndex] = React.useState(0);
    const { activeQuery, mentions, setActiveQuery, setMentions } = scaffold;
    const trigger = activeQuery?.trigger ?? '@';
    const visibleMentionOptions = selectVisibleOptions({
        activeQuery,
        mentionOptions: mentionOptionsState.options,
    });

    React.useEffect(() => {
        prefetchMentionOptions();
    }, [prefetchMentionOptions]);

    React.useEffect(() => {
        if (visibleMentionOptions.length === 0) {
            setActiveIndex(0);
            return;
        }

        setActiveIndex((index) => Math.min(index, visibleMentionOptions.length - 1));
    }, [visibleMentionOptions.length]);

    React.useEffect(() => {
        if (content.length === 0 && mentions.length > 0) {
            setMentions([]);
            onMentionsChange?.([]);
        }
    }, [content.length, mentions.length, onMentionsChange, setMentions]);

    function commitMentions(nextMentions: Mention[]) {
        setMentions(nextMentions);
        onMentionsChange?.(nextMentions);
    }

    function handleTextChange(nextContent: string, nextMentions: Mention[]) {
        onTextChange(nextContent);
        commitMentions(nextMentions);
    }

    function handleMentionSelect(option: MentionOption) {
        dismissedQueryRef.current = null;
        editorRef.current?.insertMention(option);
    }

    function handleKeyDown(event: KeyboardEvent) {
        return handlePickerKeyDown(event) || handleSubmitKeyDown(event);
    }

    function handlePickerKeyDown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            if (!(activeQuery || dismissedQueryRef.current)) {
                return false;
            }

            event.preventDefault();
            dismissedQueryRef.current = activeQuery ?? dismissedQueryRef.current;
            setActiveQuery(null);
            return true;
        }

        if (visibleMentionOptions.length === 0) {
            return false;
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            setActiveIndex((index) => (index + 1) % visibleMentionOptions.length);
            return true;
        }

        if (event.key === 'ArrowUp') {
            event.preventDefault();
            setActiveIndex(
                (index) => (index - 1 + visibleMentionOptions.length) % visibleMentionOptions.length
            );
            return true;
        }

        if (
            (event.key === 'Enter' && !(event.metaKey || event.ctrlKey || event.shiftKey)) ||
            event.key === 'Tab'
        ) {
            event.preventDefault();
            handleMentionSelect(visibleMentionOptions[activeIndex]);
            return true;
        }

        return false;
    }

    function handleActiveQueryChange(query: ActiveMentionQuery | null) {
        if (!query) {
            dismissedQueryRef.current = null;
            setActiveQuery(null);
            return;
        }

        if (isSameMentionQuery(query, dismissedQueryRef.current)) {
            setActiveQuery(null);
            return;
        }

        dismissedQueryRef.current = null;
        setActiveQuery(query);
    }

    function handleSubmitKeyDown(event: KeyboardEvent) {
        if (
            event.key !== 'Enter' ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.isComposing
        ) {
            return false;
        }

        event.preventDefault();
        onSubmit?.();
        return true;
    }

    return {
        activeIndex,
        editorRef,
        focusTextEditor: () => editorRef.current?.focus(),
        handleKeyDown,
        handleMentionSelect,
        handleTextChange,
        hasQuery: Boolean(activeQuery),
        isPathSearchActive:
            trigger !== '@' &&
            trigger !== '$' &&
            trigger !== '#' &&
            mentionOptionsState.isPathSearchActive,
        isPathSearchLoading:
            trigger !== '@' &&
            trigger !== '$' &&
            trigger !== '#' &&
            mentionOptionsState.isPathSearchLoading,
        mentions,
        onActiveQueryChange: handleActiveQueryChange,
        options: visibleMentionOptions,
        prefetchMentionOptions,
        value: content,
    } satisfies MentionComposerState;
}

function isSameMentionQuery(left: ActiveMentionQuery, right: ActiveMentionQuery | null) {
    return (
        right !== null &&
        left.end === right.end &&
        left.query === right.query &&
        left.start === right.start &&
        left.trigger === right.trigger
    );
}
