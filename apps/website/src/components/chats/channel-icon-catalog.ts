import { HashtagIcon } from '@hugeicons-pro/core-solid-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import * as React from 'react';
import type { ChannelIconEntry } from './channel-icon-catalog.generated.ts';

export type { ChannelIconEntry };

export interface ChannelIconCatalog {
    byName: ReadonlyMap<string, ChannelIconEntry>;
    entries: readonly ChannelIconEntry[];
    groups: readonly string[];
}

export const channelHashGlyph: IconSvgElement = HashtagIcon;

let catalog: ChannelIconCatalog | null = null;
let loading: Promise<ChannelIconCatalog> | null = null;
const listeners = new Set<() => void>();

export function loadChannelIconCatalog(): Promise<ChannelIconCatalog> {
    loading ??= import('./channel-icon-catalog.generated.ts')
        .then((module) => {
            catalog = {
                byName: new Map(module.channelIconCatalog.map((entry) => [entry.name, entry])),
                entries: module.channelIconCatalog,
                groups: module.channelIconGroups,
            };

            for (const listener of listeners) {
                listener();
            }

            return catalog;
        })
        .catch((error: unknown) => {
            loading = null;
            throw error;
        });

    return loading;
}

export function useChannelIconCatalog(enabled = true): ChannelIconCatalog | null {
    const loaded = React.useSyncExternalStore(subscribe, getCatalog, getCatalog);

    React.useEffect(() => {
        if (enabled) {
            loadChannelIconCatalog().catch(() => undefined);
        }
    }, [enabled]);

    return loaded;
}

export function useChannelIconGlyph(name: string | null | undefined): IconSvgElement {
    const loaded = useChannelIconCatalog(Boolean(name));

    return (name ? loaded?.byName.get(name)?.glyph : null) ?? channelHashGlyph;
}

export function filterChannelIcons(
    entries: readonly ChannelIconEntry[],
    query: string
): readonly ChannelIconEntry[] {
    const tokens = query.toLowerCase().split(/\s+/u).filter(Boolean);

    if (tokens.length === 0) {
        return entries;
    }

    return entries.filter((entry) => {
        const haystack = `${entry.label.toLowerCase()} ${entry.keywords.join(' ')}`;

        return tokens.every((token) => haystack.includes(token));
    });
}

function subscribe(listener: () => void) {
    listeners.add(listener);

    return () => {
        listeners.delete(listener);
    };
}

function getCatalog() {
    return catalog;
}
