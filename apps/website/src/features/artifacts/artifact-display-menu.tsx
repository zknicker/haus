import { Dropdown, Header, Label, Separator } from '@heroui/react';
import { SlidersHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { HeaderMenuButton } from '../page-header/header-menu-button.tsx';
import { ArtifactSortSections } from './artifact-sort-menu.tsx';
import {
    type ArtifactLibraryLayout,
    setArtifactLibraryLayout,
    useArtifactLibraryLayout,
} from './library-layout.ts';

const libraryLayouts: readonly { id: ArtifactLibraryLayout; label: string }[] = [
    { id: 'list', label: 'List' },
    { id: 'grid', label: 'Grid' },
];

export function ArtifactDisplayMenu() {
    const layout = useArtifactLibraryLayout();
    return (
        <HeaderMenuButton icon={SlidersHorizontalIcon} label="Display">
            <Dropdown.Menu aria-label="Display">
                <Dropdown.Section
                    disallowEmptySelection
                    onSelectionChange={(keys) => {
                        const next = libraryLayouts.find(
                            (entry) => keys !== 'all' && keys.has(entry.id)
                        );
                        if (next) {
                            setArtifactLibraryLayout(next.id);
                        }
                    }}
                    selectedKeys={new Set([layout])}
                    selectionMode="single"
                >
                    <Header>Layout</Header>
                    {libraryLayouts.map((entry) => (
                        <Dropdown.Item id={entry.id} key={entry.id} textValue={entry.label}>
                            <Label>{entry.label}</Label>
                            <Dropdown.ItemIndicator />
                        </Dropdown.Item>
                    ))}
                </Dropdown.Section>
                <Separator />
                <ArtifactSortSections />
            </Dropdown.Menu>
        </HeaderMenuButton>
    );
}
