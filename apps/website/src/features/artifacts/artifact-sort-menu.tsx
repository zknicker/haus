import { Dropdown, Header, Label, Separator } from '@heroui/react';
import {
    type LibrarySortDirection,
    librarySortKeys,
    setArtifactLibrarySort,
    useArtifactLibrarySort,
} from './library-sort.ts';

const directions: readonly { id: LibrarySortDirection; label: string }[] = [
    { id: 'asc', label: 'Ascending' },
    { id: 'desc', label: 'Descending' },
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
                        <Label>{entry.label}</Label>
                        <Dropdown.ItemIndicator />
                    </Dropdown.Item>
                ))}
            </Dropdown.Section>
        </>
    );
}
