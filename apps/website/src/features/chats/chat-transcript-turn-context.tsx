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

export function readTurnContext(entry: TranscriptTurnEntry, followsAuthor: boolean) {
    const cause = getTurnCause(entry.items);
    return {
        cause,
        continues: (followsAuthor || entry.continuesPrevious) && !cause,
    };
}
