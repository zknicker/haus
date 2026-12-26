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
import {
    buildProjectIconRows,
    type ProjectIconRow,
    projectIconRowIndex,
} from './project-icon-grid-rows.ts';

const columns = 8;
const estimatedRowHeights = { header: 28, icons: 36 } as const;
const overscanRows = 4;

export function ProjectIconGrid({
    color,
    onSelect,
    query,
    selectedIcon,
}: {
    color: string | null;
    onSelect: (icon: string) => void;
    query: string;
    selectedIcon: string | null;
}) {
    const catalog = useChannelIconCatalog();

    if (!catalog) {
        return <div className="mt-3 h-72 min-h-0" />;
    }

    return (
        <ProjectIconCatalogGrid
            catalog={catalog}
            color={color}
            onSelect={onSelect}
            query={query}
            selectedIcon={selectedIcon}
        />
    );
}

function ProjectIconCatalogGrid({
    catalog,
    color,
    onSelect,
    query,
    selectedIcon,
}: {
    catalog: ChannelIconCatalog;
    color: string | null;
    onSelect: (icon: string) => void;
    query: string;
    selectedIcon: string | null;
}) {
    const scrollerRef = React.useRef<HTMLDivElement | null>(null);
    const trimmedQuery = query.trim();
    const rows = React.useMemo(
        () =>
            buildProjectIconRows({
                columns,
                entries: filterChannelIcons(catalog.entries, trimmedQuery),
                groups: catalog.groups,
                isGrouped: trimmedQuery.length === 0,
            }),
        [catalog, trimmedQuery]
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
            className="project-icon-swatches mt-3 h-72 min-h-0 overflow-y-auto"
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
                            <ProjectIconGridRow
                                onSelect={onSelect}
                                row={rows[item.index] as ProjectIconRow}
                                selectedIcon={selectedIcon}
                            />
                        </div>
                    ))}
                </div>
            )}
        </ScrollShadow>
    );
}

function ProjectIconGridRow({
    onSelect,
    row,
    selectedIcon,
}: {
    onSelect: (icon: string) => void;
    row: ProjectIconRow;
    selectedIcon: string | null;
}) {
    if (row.kind === 'header') {
        return <h4 className="text-muted px-1 pt-2 pb-1 text-xs font-medium">{row.group}</h4>;
    }

    return (
        <div className="grid grid-cols-8 justify-items-center gap-0.5 pb-0.5">
            {row.entries.map((entry) => (
                <ProjectIconButton
                    entry={entry}
                    isSelected={entry.name === selectedIcon}
                    key={entry.name}
                    onSelect={onSelect}
                />
            ))}
        </div>
    );
}

const ProjectIconButton = React.memo(function ProjectIconButton({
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
    rows: readonly ProjectIconRow[];
    selectedIcon: string | null;
    virtualizer: Virtualizer<HTMLDivElement, Element>;
}) {
    const [iconToReveal] = React.useState(selectedIcon);
    const [rowsAtOpen] = React.useState(rows);

    React.useLayoutEffect(() => {
        if (!iconToReveal || rows !== rowsAtOpen) {
            return;
        }

        const index = projectIconRowIndex(rows, iconToReveal);
        if (index === -1) {
            return;
        }

        virtualizer.scrollToIndex(index, { align: 'center' });
    }, [iconToReveal, rows, rowsAtOpen, virtualizer]);
}
