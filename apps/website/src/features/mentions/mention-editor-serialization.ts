import type { Node as ProseMirrorNode } from 'prosemirror-model';
import type { Mention } from './mention-types.ts';

export function serializeMentionDoc(doc: ProseMirrorNode) {
    const mentions: Mention[] = [];
    let content = '';

    for (let index = 0; index < doc.childCount; index += 1) {
        const paragraph = doc.child(index);

        if (index > 0) {
            content += '\n';
        }

        for (let paragraphIndex = 0; paragraphIndex < paragraph.childCount; paragraphIndex += 1) {
            const node = paragraph.child(paragraphIndex);

            if (node.isText) {
                content += node.text ?? '';
                continue;
            }

            if (node.type.name !== 'mention') {
                continue;
            }

            const text = String(node.attrs.text);
            const start = content.length;

            content += text;
            mentions.push({
                end: start + text.length,
                id: node.attrs.id,
                kind: node.attrs.kind,
                label: node.attrs.label,
                metadata: readMentionMetadata(node.attrs.metadata),
                projection: node.attrs.projection,
                start,
                text,
            });
        }
    }

    return { content, mentions };
}

export function readMentionMetadata(value: unknown) {
    return value && typeof value === 'object' && !Array.isArray(value)
        ? (value as Record<string, unknown>)
        : undefined;
}
