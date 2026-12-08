import type { ChannelIconEntry } from '../../components/chats/channel-icon-catalog.ts';

export type ChannelIconRow =
    | {
          readonly entries: readonly ChannelIconEntry[];
          readonly key: string;
          readonly kind: 'icons';
      }
    | { readonly group: string; readonly key: string; readonly kind: 'header' };

export function buildChannelIconRows({
    columns,
    entries,
    groups,
    isGrouped,
}: {
    columns: number;
    entries: readonly ChannelIconEntry[];
    groups: readonly string[];
    isGrouped: boolean;
}): readonly ChannelIconRow[] {
    if (!isGrouped) {
        return chunk(entries, columns).map((run, index) => ({
            entries: run,
            key: `results-${index}`,
            kind: 'icons',
        }));
    }

    const byGroup = new Map<string, ChannelIconEntry[]>();
    for (const entry of entries) {
        const bucket = byGroup.get(entry.group);
        if (bucket) {
            bucket.push(entry);
        } else {
            byGroup.set(entry.group, [entry]);
        }
    }

    const rows: ChannelIconRow[] = [];
    for (const group of groups) {
        const inGroup = byGroup.get(group);
        if (!inGroup?.length) {
            continue;
        }

        rows.push({ group, key: `header-${group}`, kind: 'header' });
        for (const [index, run] of chunk(inGroup, columns).entries()) {
            rows.push({ entries: run, key: `${group}-${index}`, kind: 'icons' });
        }
    }

    return rows;
}

export function channelIconRowIndex(rows: readonly ChannelIconRow[], name: string): number {
    return rows.findIndex(
        (row) => row.kind === 'icons' && row.entries.some((entry) => entry.name === name)
    );
}

function chunk<T>(items: readonly T[], size: number): (readonly T[])[] {
    const runs: T[][] = [];
    for (let index = 0; index < items.length; index += size) {
        runs.push(items.slice(index, index + size));
    }

    return runs;
}
