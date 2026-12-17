import { Dropdown, Header, Label, Separator } from '@heroui/react';
import {
    ArrowDown02Icon,
    ArrowUp02Icon,
    Clock01Icon,
    Files01Icon,
    HardDriveIcon,
    TextFontIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import {
    type LibrarySortDirection,
    librarySortKeys,
    setArtifactLibrarySort,
    useArtifactLibrarySort,
} from './library-sort.ts';

const sortIcons = {
    kind: Files01Icon,
    modified: Clock01Icon,
    name: TextFontIcon,
    size: HardDriveIcon,
};

const directions: readonly {
    icon: typeof ArrowUp02Icon;
    id: LibrarySortDirection;
    label: string;
}[] = [
    { icon: ArrowUp02Icon, id: 'asc', label: 'Ascending' },
    { icon: ArrowDown02Icon, id: 'desc', label: 'Descending' },
];

export function ArtifactSortSections() {
    const sort = useArtifactLibrarySort();
    return (
        <>
            <Dropdown.Section
                disallowEmptySelection
                onSelectionChange={(keys) => {
                    const next = librarySortKeys.find(
                        (entry) => keys !== 'all' && keys.has(entry.id)
                    );
                    if (next) {
                        setArtifactLibrarySort({ ...sort, by: next.id });
                    }
                }}
                selectedKeys={new Set([sort.by])}
                selectionMode="single"
            >
                <Header>Sort by</Header>
                {librarySortKeys.map((entry) => (
                    <Dropdown.Item id={entry.id} key={entry.id} textValue={entry.label}>
                        <Icon icon={sortIcons[entry.id]} size={16} />
                        <Label>{entry.label}</Label>
                        <Dropdown.ItemIndicator />
                    </Dropdown.Item>
                ))}
            </Dropdown.Section>
            <Separator />
            <Dropdown.Section
                disallowEmptySelection
                onSelectionChange={(keys) => {
                    const next = directions.find((entry) => keys !== 'all' && keys.has(entry.id));
                    if (next) {
                        setArtifactLibrarySort({ ...sort, direction: next.id });
                    }
                }}
                selectedKeys={new Set([sort.direction])}
                selectionMode="single"
            >
                <Header>Order</Header>
                {directions.map((entry) => (
                    <Dropdown.Item id={entry.id} key={entry.id} textValue={entry.label}>
                        <Icon icon={entry.icon} size={16} />
                        <Label>{entry.label}</Label>
                        <Dropdown.ItemIndicator />
                    </Dropdown.Item>
                ))}
            </Dropdown.Section>
        </>
    );
}
