import { Folder01Icon } from '@hugeicons-pro/core-solid-rounded';
import type { IconSvgElement } from '@hugeicons/react';
import * as React from 'react';
import type { ChannelIconEntry } from './channel-icon-catalog.generated.ts';

export type { ChannelIconEntry };

export interface ChannelIconCatalog {
    byName: ReadonlyMap<string, ChannelIconEntry>;
    entries: readonly ChannelIconEntry[];
    groups: readonly string[];
}

export const projectFolderGlyph: IconSvgElement = Folder01Icon;

let catalog: ChannelIconCatalog | null = null;
let loading: Promise<ChannelIconCatalog> | null = null;
let failed = false;
const listeners = new Set<() => void>();

export function loadChannelIconCatalog() {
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
            failed = true;
            for (const listener of listeners) {
                listener();
            }
            throw error;
        });

    return loading;
}

export function useChannelIconCatalog(enabled = true) {
    const loaded = React.useSyncExternalStore(subscribe, getCatalog, getCatalog);

    React.useEffect(() => {
        if (enabled) {
            loadChannelIconCatalog().catch(() => undefined);
        }
    }, [enabled]);

    return loaded;
}

export function useProjectIconGlyph(name: string | null | undefined) {
    const loaded = useChannelIconCatalog(Boolean(name));
    const isMissing = React.useSyncExternalStore(subscribe, hasFailed, hasFailed);

    return projectIconGlyph(loaded, name, isMissing);
}

export function projectIconGlyph(
    loaded: ChannelIconCatalog | null,
    name: string | null | undefined,
    isMissing: boolean
) {
    if (!name || isMissing) {
        return projectFolderGlyph;
    }
    return loaded ? (loaded.byName.get(name)?.glyph ?? projectFolderGlyph) : null;
}

export function filterChannelIcons(entries: readonly ChannelIconEntry[], query: string) {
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

function hasFailed() {
    return failed && catalog === null;
}
