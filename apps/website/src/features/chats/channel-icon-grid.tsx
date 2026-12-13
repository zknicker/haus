import { Button, ScrollShadow } from '@heroui/react';
import { useVirtualizer, type Virtualizer } from '@tanstack/react-virtual';
import * as React from 'react';
import { getChannelColorStyle } from '../../components/chats/channel-color-options.ts';
import {
    type ChannelIconCatalog,
    type ChannelIconEntry,
    filterChannelIcons,
    useChannelIconCatalog,
} from '../../components/chats/channel-icon-catalog.ts';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import {
    buildChannelIconRows,
    type ChannelIconRow,
    channelIconRowIndex,
} from './channel-icon-grid-rows.ts';

const channelIconGridVariants = {
    compact: { columns: 8, columnsClassName: 'grid-cols-8', heightClassName: 'h-72' },
    tall: { columns: 9, columnsClassName: 'grid-cols-9', heightClassName: 'h-80' },
} as const;

export type ChannelIconGridSize = keyof typeof channelIconGridVariants;

type ChannelIconGridVariant = (typeof channelIconGridVariants)[ChannelIconGridSize];

const estimatedRowHeights = { header: 28, icons: 36 } as const;
const overscanRows = 4;

export function ChannelIconGrid({
    color,
    onSelect,
    query,
    selectedIcon,
    size = 'compact',
}: {
    color: string | null;
    onSelect: (icon: string) => void;
    query: string;
    selectedIcon: string | null;
    size?: ChannelIconGridSize;
}) {
    const catalog = useChannelIconCatalog();
    const variant = channelIconGridVariants[size];

    if (!catalog) {
        return <div className={cn(variant.heightClassName, 'mt-3 min-h-0')} />;
    }

    return (
        <ChannelIconCatalogGrid
            catalog={catalog}
            color={color}
            onSelect={onSelect}
            query={query}
            selectedIcon={selectedIcon}
            variant={variant}
        />
    );
}

function ChannelIconCatalogGrid({
    catalog,
    color,
    onSelect,
    query,
    selectedIcon,
    variant,
}: {
    catalog: ChannelIconCatalog;
    color: string | null;
    onSelect: (icon: string) => void;
    query: string;
    selectedIcon: string | null;
    variant: ChannelIconGridVariant;
}) {
    const scrollerRef = React.useRef<HTMLDivElement | null>(null);
    const trimmedQuery = query.trim();
    const rows = React.useMemo(
        () =>
            buildChannelIconRows({
                columns: variant.columns,
                entries: filterChannelIcons(catalog.entries, trimmedQuery),
                groups: catalog.groups,
                isGrouped: trimmedQuery.length === 0,
            }),
        [catalog, trimmedQuery, variant.columns]
    );

    const virtualizer = useVirtualizer({
        count: rows.length,
        estimateSize: (index) =>
            rows[index]?.kind === 'header' ? estimatedRowHeights.header : estimatedRowHeights.icons,
        getScrollElement: () => scrollerRef.current,
        overscan: overscanRows,
    });

    useScrollToSelection({ rows, selectedIcon, virtualizer });

    return (
        <ScrollShadow
            className={cn(
                variant.heightClassName,
                'channel-icon-swatches mt-3 min-h-0 overflow-y-auto'
            )}
            data-scroll-shadow-mode="manual"
            ref={scrollerRef}
            style={getChannelColorStyle(color)}
        >
            {rows.length === 0 ? (
                <p className="text-muted p-2 text-sm">No icons match.</p>
            ) : (
                <div className="relative" style={{ height: virtualizer.getTotalSize() }}>
                    {virtualizer.getVirtualItems().map((item) => (
                        <div
                            className="absolute inset-x-0 top-0"
                            data-index={item.index}
                            key={item.key}
                            ref={virtualizer.measureElement}
                            style={{ transform: `translateY(${item.start}px)` }}
                        >
                            <ChannelIconGridRow
                                columnsClassName={variant.columnsClassName}
                                onSelect={onSelect}
                                row={rows[item.index] as ChannelIconRow}
                                selectedIcon={selectedIcon}
                            />
                        </div>
                    ))}
                </div>
            )}
        </ScrollShadow>
    );
}

function ChannelIconGridRow({
    columnsClassName,
    onSelect,
    row,
    selectedIcon,
}: {
    columnsClassName: string;
    onSelect: (icon: string) => void;
    row: ChannelIconRow;
    selectedIcon: string | null;
}) {
    if (row.kind === 'header') {
        return <h4 className="text-muted px-1 pt-2 pb-1 text-xs font-medium">{row.group}</h4>;
    }

    return (
        <div className={cn('grid justify-items-center gap-0.5 pb-0.5', columnsClassName)}>
            {row.entries.map((entry) => (
                <ChannelIconButton
                    entry={entry}
                    isSelected={entry.name === selectedIcon}
                    key={entry.name}
                    onSelect={onSelect}
                />
            ))}
        </div>
    );
}

const ChannelIconButton = React.memo(function ChannelIconButton({
    entry,
    isSelected,
    onSelect,
}: {
    entry: ChannelIconEntry;
    isSelected: boolean;
    onSelect: (icon: string) => void;
}) {
    return (
        <Button
            aria-label={entry.label}
            aria-pressed={isSelected}
            isIconOnly
            onPress={() => onSelect(entry.name)}
            size="md"
            variant={isSelected ? 'secondary' : 'ghost'}
        >
            <Icon icon={entry.glyph} size={24} style={{ height: 24, width: 24 }} />
        </Button>
    );
});

function useScrollToSelection({
    rows,
    selectedIcon,
    virtualizer,
}: {
    rows: readonly ChannelIconRow[];
    selectedIcon: string | null;
    virtualizer: Virtualizer<HTMLDivElement, Element>;
}) {
    const [iconToReveal] = React.useState(selectedIcon);
    const [rowsAtOpen] = React.useState(rows);

    React.useLayoutEffect(() => {
        if (!iconToReveal || rows !== rowsAtOpen) {
            return;
        }

        const index = channelIconRowIndex(rows, iconToReveal);
        if (index === -1) {
            return;
        }

        virtualizer.scrollToIndex(index, { align: 'center' });
    }, [iconToReveal, rows, rowsAtOpen, virtualizer]);
}
