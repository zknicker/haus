import type { Node as ProseMirrorNode } from 'prosemirror-model';
import type { NodeView } from 'prosemirror-view';
import { createRoot } from 'react-dom/client';
import { readMentionMetadata } from './mention-editor-serialization.ts';
import type { MentionKind } from './mention-types.ts';
import { ReferenceChip } from './reference-chip.tsx';

export function createMentionNodeView(node: ProseMirrorNode) {
    const dom = document.createElement('span');
    dom.contentEditable = 'false';
    const root = createRoot(dom);
    function render(mention: ProseMirrorNode) {
        root.render(
            <ReferenceChip
                id={mention.attrs.id}
                kind={mention.attrs.kind as MentionKind}
                label={mention.attrs.label}
                metadata={readMentionMetadata(mention.attrs.metadata)}
            />
        );
    }
    render(node);
    return {
        dom,
        destroy() {
            queueMicrotask(() => root.unmount());
        },
        ignoreMutation() {
            return true;
        },
        update(next) {
            if (next.type.name !== 'mention') {
                return false;
            }
            render(next);
            return true;
        },
    } satisfies NodeView;
}
