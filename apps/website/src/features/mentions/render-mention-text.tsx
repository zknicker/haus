import { normalizeMentions } from './mention-text.ts';
import type { Mention } from './mention-types.ts';

export function splitMentionText(content: string, mentions: readonly Mention[]) {
    const normalized = normalizeMentions(content, mentions);
    const fragments: Array<
        { start: number; text: string; type: 'text' } | { mention: Mention; type: 'mention' }
    > = [];
    let cursor = 0;

    for (const mention of normalized) {
        if (mention.start > cursor) {
            fragments.push({
                start: cursor,
                text: content.slice(cursor, mention.start),
                type: 'text',
            });
        }

        fragments.push({ mention, type: 'mention' });
        cursor = mention.end;
    }

    if (cursor < content.length || fragments.length === 0) {
        fragments.push({
            start: cursor,
            text: content.slice(cursor),
            type: 'text',
        });
    }

    return fragments;
}
