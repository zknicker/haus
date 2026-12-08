import { Dropdown, Header, Label, Separator } from '@heroui/react';
import { ArrowDown01Icon, ArrowUp01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import {
    type LibrarySortDirection,
    librarySortKeys,
    setArtifactLibrarySort,
    useArtifactLibrarySort,
} from './library-sort.ts';

const directions: readonly {
    icon: typeof ArrowUp01Icon;
    id: LibrarySortDirection;
    label: string;
}[] = [
    { icon: ArrowUp01Icon, id: 'asc', label: 'Ascending' },
    { icon: ArrowDown01Icon, id: 'desc', label: 'Descending' },
];

/** The sort choices: what files sort by, and which way, as sections of the Display menu. */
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
                        <Icon aria-hidden="true" icon={entry.icon} size={16} />
                        <Label>{entry.label}</Label>
                        <Dropdown.ItemIndicator />
                    </Dropdown.Item>
                ))}
            </Dropdown.Section>
        </>
    );
}
