import { splitBlock } from 'prosemirror-commands';
import { Fragment, type Node as ProseMirrorNode } from 'prosemirror-model';
import { TextSelection, type EditorState } from 'prosemirror-state';
import type { EditorView } from 'prosemirror-view';
import { mentionSchema } from './mention-document.ts';
import { getActiveMentionQuery } from './mention-text.ts';
import type { ActiveMentionQuery, MentionOption } from './mention-types.ts';

export function getActiveQuery(doc: ProseMirrorNode, position: number) {
    const beforeCaret = doc.textBetween(0, position, '\n', '\n');

    return getActiveMentionQuery(beforeCaret, beforeCaret.length);
}

export function insertMentionOption(view: EditorView | null, option: MentionOption) {
    if (!view) {
        return;
    }

    const { selection } = view.state;
    const activeQuery = selection.empty ? getActiveQuery(view.state.doc, selection.from) : null;
    const from = activeQuery ? selection.from - optionQueryLength(activeQuery) : selection.from;
    const to = activeQuery ? selection.from : selection.to;
    const mention = mentionSchema.nodes.mention.create({
        id: option.id,
        kind: option.kind,
        label: option.label,
        metadata: option.metadata ?? null,
        projection: option.projection,
        text: option.insertText,
    });
    const before = view.state.doc.textBetween(Math.max(0, from - 1), from, '\n', '\n');
    const after = view.state.doc.textBetween(to, to + 1, '\n', '\n');
    const leadingSpace =
        activeQuery || before.length === 0 || /\s$/u.test(before) ? null : mentionSchema.text(' ');
    const trailingSpace = /^\s/u.test(after) ? null : mentionSchema.text(' ');
    const replacement = Fragment.fromArray(
        [leadingSpace, mention, trailingSpace].filter(
            (node): node is ProseMirrorNode => node !== null
        )
    );
    const selectionPosition = from + replacement.size;
    const transaction = view.state.tr.replaceWith(from, to, replacement);

    transaction.setSelection(TextSelection.create(transaction.doc, selectionPosition));

    view.dispatch(transaction);
    view.focus();
}

export function handleLineBreakKeyDown(view: EditorView, event: KeyboardEvent) {
    if (!isMentionEditorLineBreakShortcut(event)) {
        return false;
    }

    event.preventDefault();
    return splitBlock(view.state, view.dispatch, view);
}

function optionQueryLength(activeQuery: ActiveMentionQuery) {
    return activeQuery.end - activeQuery.start;
}

export function deleteMentionBeforeCaret(state: EditorState, dispatch?: EditorView['dispatch']) {
    if (!state.selection.empty) {
        return false;
    }

    const { $from } = state.selection;
    const parentOffset = $from.parentOffset;
    let childOffset = 0;

    for (let index = 0; index < $from.parent.childCount; index += 1) {
        const node = $from.parent.child(index);
        const nextOffset = childOffset + node.nodeSize;

        if (node.type.name === 'mention' && parentOffset === nextOffset) {
            dispatch?.(
                state.tr
                    .delete($from.start() + childOffset, $from.start() + nextOffset)
                    .scrollIntoView()
            );
            return true;
        }

        if (
            node.isText &&
            node.text === ' ' &&
            parentOffset === nextOffset &&
            index > 0 &&
            $from.parent.child(index - 1).type.name === 'mention'
        ) {
            const mentionStart = childOffset - $from.parent.child(index - 1).nodeSize;

            dispatch?.(
                state.tr
                    .delete($from.start() + mentionStart, $from.start() + nextOffset)
                    .scrollIntoView()
            );
            return true;
        }

        childOffset = nextOffset;
    }

    return false;
}

export function isMentionEditorLineBreakShortcut(
    event: Pick<KeyboardEvent, 'isComposing' | 'key' | 'shiftKey'>
) {
    return event.key === 'Enter' && event.shiftKey && !event.isComposing;
}
