import { ScrollShadow } from '@heroui/react';
import type * as React from 'react';

export const mediaStripTileAttribute = 'data-media-strip-tile';

export const mediaStripTriggerClassName =
    'chat-attachment-trigger block shrink-0 snap-start rounded-xl text-start outline-none';

export const mediaStripMarkSize = 36;

export const mediaStripTileClassName = 'chat-attachment--strip-tile';

export const mediaStripPlaceholderClassName =
    'h-(--chat-media-tile-height) w-(--chat-media-tile-width) shrink-0 snap-start rounded-xl border border-border';

export function MessageMediaStrip({ children }: { children: React.ReactNode }) {
    return (
        <ScrollShadow
            className="flex max-w-full min-w-0 snap-x snap-mandatory gap-2 overscroll-x-contain"
            data-slot="message-media-strip"
            hideScrollBar
            onKeyDown={walkTiles}
            orientation="horizontal"
            size={32}
        >
            {children}
        </ScrollShadow>
    );
}

function walkTiles(event: React.KeyboardEvent<HTMLDivElement>) {
    const step = stepByKey[event.key];
    const target = event.target;
    if (!(step && target instanceof HTMLElement && target.hasAttribute(mediaStripTileAttribute))) {
        return;
    }
    const tiles = [
        ...event.currentTarget.querySelectorAll<HTMLElement>(`[${mediaStripTileAttribute}]`),
    ];
    const next = tiles[tiles.indexOf(target) + step];
    if (next) {
        event.preventDefault();
        next.focus();
    }
}

const stepByKey: Partial<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };
