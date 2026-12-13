import type { ChatMessage } from '@haus/api';
import type { HausOutputs } from '../../lib/haus-server.tsx';

export type ChatMessageLayout = Pick<
    ChatMessage,
    | 'attachments'
    | 'author'
    | 'body'
    | 'chatId'
    | 'createdAt'
    | 'id'
    | 'nonce'
    | 'reply'
    | 'runId'
    | 'sequence'
    | 'serverId'
>;

export interface TranscriptPage {
    entries: readonly ChatMessageLayout[];
    nextAfterSequence: number | null;
    nextBeforeSequence: number | null;
    scannedThroughSequence: number;
}

export interface TranscriptLayout {
    entries: readonly ChatMessageLayout[];
    nextAfterSequence: number | null;
    nextBeforeSequence: number | null;
}

export type ChatMessagePage = HausOutputs['chat']['messages'];

export function toChatMessageLayout(message: ChatMessage) {
    return {
        attachments: message.attachments,
        author: message.author,
        body: message.body,
        chatId: message.chatId,
        createdAt: message.createdAt,
        id: message.id,
        nonce: message.nonce,
        reply: message.reply,
        runId: message.runId,
        sequence: message.sequence,
        serverId: message.serverId,
    } satisfies ChatMessageLayout;
}

export function toTranscriptPage(page: ChatMessagePage) {
    return {
        entries: page.messages.map(toChatMessageLayout).sort(bySequence),
        nextAfterSequence: page.nextAfterSequence,
        nextBeforeSequence: page.nextBeforeSequence,
        scannedThroughSequence: page.scannedThroughSequence,
    } satisfies TranscriptPage;
}

export function mergeTranscriptPages(pages: readonly TranscriptPage[] | undefined) {
    if (!pages) {
        return undefined;
    }
    const byId = new Map<string, ChatMessageLayout>();
    for (const page of pages) {
        for (const entry of page.entries) {
            if (!byId.has(entry.id)) {
                byId.set(entry.id, entry);
            }
        }
    }
    return {
        entries: [...byId.values()].sort(bySequence),
        nextAfterSequence: pages[0]?.nextAfterSequence ?? null,
        nextBeforeSequence: pages.at(-1)?.nextBeforeSequence ?? null,
    } satisfies TranscriptLayout | undefined;
}

export function appendToNewestPage(pages: readonly TranscriptPage[], tail: TranscriptPage) {
    const [newest, ...older] = pages;
    if (!newest) {
        return [...pages] satisfies TranscriptPage[];
    }
    const known = new Set(newest.entries.map((entry) => entry.id));
    const added = tail.entries.filter((entry) => !known.has(entry.id));
    const scannedThroughSequence = Math.max(
        newest.scannedThroughSequence,
        tail.scannedThroughSequence
    );
    if (added.length === 0 && scannedThroughSequence === newest.scannedThroughSequence) {
        return [...pages] satisfies TranscriptPage[];
    }
    return [
        {
            ...newest,
            entries: [...newest.entries, ...added].sort(bySequence),
            scannedThroughSequence,
        },
        ...older,
    ] satisfies TranscriptPage[];
}

function bySequence(left: ChatMessageLayout, right: ChatMessageLayout) {
    return left.sequence - right.sequence;
}
