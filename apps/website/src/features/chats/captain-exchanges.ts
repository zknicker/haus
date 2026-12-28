import type { CaptainPost } from '../../hooks/servers/use-captain-posts.ts';
import type { TranscriptEntry, TranscriptTurnEntry } from './chat-transcript-model.ts';

export interface CaptainExchange {
    captainId: string;
    captainName: string;
    sent: readonly CaptainPost[];
}

export type CaptainExchangeEntry = TranscriptTurnEntry & { exchange: CaptainExchange };

interface OpenExchange {
    entry: TranscriptTurnEntry;
    sent: CaptainPost[];
}

export function groupCaptainExchanges(
    entries: readonly TranscriptEntry[],
    { ownerAgentId, posts }: { ownerAgentId: string; posts: readonly CaptainPost[] }
) {
    const waiting = [...posts].sort((left, right) => sentAt(left) - sentAt(right));
    const grouped: TranscriptEntry[] = [];
    const open = new Map<string, OpenExchange>();

    const start = (captainId: string, entry: TranscriptTurnEntry, captainName: string) => {
        const sent: CaptainPost[] = [];
        const started = {
            ...entry,
            continuesPrevious: false,
            exchange: { captainId, captainName, sent },
        };
        grouped.push(started);
        open.set(captainId, { entry: started, sent });
        return started;
    };
    const send = (post: CaptainPost) => {
        const captainId = post.captain.agentId;
        if (!open.has(captainId)) {
            start(captainId, postEntry(post), post.channelName);
        }
        open.get(captainId)?.sent.push(post);
    };
    const receive = (entry: TranscriptTurnEntry, captainId: string) => {
        const current = open.get(captainId)?.entry;
        if (current) {
            current.items.push(...entry.items);
        } else {
            start(captainId, { ...entry, items: [...entry.items] }, senderName(entry));
        }
    };

    for (const entry of entries) {
        const at = entry.timestamp ? Date.parse(entry.timestamp) : Number.NEGATIVE_INFINITY;
        while (waiting[0] && sentAt(waiting[0]) < at) {
            send(waiting.shift() as CaptainPost);
        }
        const captainId = otherCaptain(entry, ownerAgentId);
        if (captainId && entry.kind === 'turn') {
            receive(entry, captainId);
        } else {
            grouped.push(entry);
            open.clear();
        }
    }
    waiting.forEach(send);
    return grouped;
}

export function isCaptainExchange(entry: TranscriptEntry): entry is CaptainExchangeEntry {
    return entry.kind === 'turn' && entry.exchange !== undefined;
}

export function sameExchange(
    previous: CaptainExchange | undefined,
    next: CaptainExchange | undefined
) {
    return (
        previous === next ||
        (previous?.captainId === next?.captainId &&
            previous?.sent.length === next?.sent.length &&
            Boolean(previous?.sent.every((post, index) => post === next?.sent[index])))
    );
}

function otherCaptain(entry: TranscriptEntry, ownerAgentId: string) {
    return entry.kind === 'turn' && entry.actor?.kind === 'agent' && entry.actor.id !== ownerAgentId
        ? entry.actor.id
        : null;
}

function senderName(entry: TranscriptTurnEntry) {
    const [first] = entry.items;
    return first?.kind === 'row' && first.row.kind === 'message' ? first.row.message.sender : '';
}

function sentAt(post: CaptainPost) {
    return Date.parse(post.captain.createdAt);
}

function postEntry(post: CaptainPost) {
    return {
        actor: { id: post.captain.agentId, kind: 'agent' },
        continuesPrevious: false,
        id: post.messageId,
        items: [],
        key: `agent:${post.captain.agentId}`,
        kind: 'turn',
        participant: 'agent',
        responseId: null,
        timestamp: post.captain.createdAt,
    } satisfies TranscriptTurnEntry;
}
