import type { ChatMessageReaction } from '@haus/api';
import { reactionKey } from '../../../hooks/servers/fresh-reactions.ts';

export type ReactionActor = ChatMessageReaction['actors'][number];

export interface ReactionSticker {
    actor: ReactionActor;
    emoji: string;
    key: string;
    own: boolean;
}

export interface ReactionPile {
    overflow: readonly ReactionSticker[];
    stickers: readonly ReactionSticker[];
}

export const maxPileStickers = 4;
export const restStep = 19;
export const fanStep = 30;

export function buildReactionPile({
    pending,
    reactions,
    viewerUserId,
}: {
    pending: readonly string[];
    reactions: readonly ChatMessageReaction[];
    viewerUserId?: string;
}) {
    const pairs: { actor: ReactionActor; emoji: string }[] = [];
    const seen = new Set<string>();
    const add = (emoji: string, actor: ReactionActor) => {
        const key = reactionKey(emoji, actor.id);
        if (!seen.has(key)) {
            seen.add(key);
            pairs.push({ actor, emoji });
        }
    };
    for (const reaction of reactions) {
        for (const actor of reaction.actors) {
            add(reaction.emoji, actor);
        }
    }
    if (viewerUserId) {
        for (const emoji of pending) {
            add(emoji, { handle: null, id: viewerUserId, kind: 'human' });
        }
    }

    const ownEmoji = new Set(
        pairs.filter(({ actor }) => actor.id === viewerUserId).map(({ emoji }) => emoji)
    );
    const all = pairs.map(({ actor, emoji }) => ({
        actor,
        emoji,
        key: reactionKey(emoji, actor.id),
        own: ownEmoji.has(emoji),
    }));

    return {
        overflow: all.slice(maxPileStickers),
        stickers: all.slice(0, maxPileStickers),
    } satisfies ReactionPile;
}

export const stickerLean = 8;

export function stickerTilt(index: number) {
    return index % 2 === 0 ? -stickerLean : stickerLean;
}

type StickerIdentity = Pick<ReactionSticker, 'actor' | 'emoji'>;

export function stickerSeed(messageId: string, sticker: StickerIdentity) {
    return stableHash(`${messageId}:${sticker.emoji}:${sticker.actor.id}`);
}

export function stableHash(text: string) {
    let hash = 0x81_1c_9d_c5;
    for (let index = 0; index < text.length; index += 1) {
        hash ^= text.charCodeAt(index);
        hash = Math.imul(hash, 0x01_00_01_93);
    }
    return hash >>> 0;
}

export function pileWidths(slots: number) {
    return { fan: slots * fanStep + 18, rest: slots * restStep + 13 };
}
