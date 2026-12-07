import type { MessageCause } from '@haus/api';
import type { TranscriptItem, TranscriptTurnEntry } from './chat-transcript-model.ts';

export function getTurnCause(items: TranscriptItem[]): MessageCause | null {
    for (const item of items) {
        if (item.kind === 'row' && item.row.kind === 'message' && item.row.message.cause) {
            return item.row.message.cause;
        }
    }

    return null;
}

/**
 * `continues`: the turn stacks under its author's previous bubble with no
 * name or avatar of its own — a same-author follow-up, or a reply continuing
 * its author's previous reply. A cause line always reopens the author.
 */
export function readTurnContext(entry: TranscriptTurnEntry, followsAuthor: boolean) {
    const cause = getTurnCause(entry.items);
    return {
        cause,
        continues: (followsAuthor || entry.continuesPrevious) && !cause,
    };
}
