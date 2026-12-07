import { Dropdown, Header, Label, Separator } from '@heroui/react';
import {
    GridViewIcon,
    ListViewIcon,
    SlidersHorizontalIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { HeaderMenuButton } from '../page-header/header-menu-button.tsx';
import { ArtifactSortSections } from './artifact-sort-menu.tsx';
import {
    type ArtifactLibraryLayout,
    setArtifactLibraryLayout,
    useArtifactLibraryLayout,
} from './library-layout.ts';

const libraryLayouts: readonly {
    icon: typeof GridViewIcon;
    id: ArtifactLibraryLayout;
    label: string;
}[] = [
    { icon: ListViewIcon, id: 'list', label: 'List' },
    { icon: GridViewIcon, id: 'grid', label: 'Grid' },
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
                            <Icon aria-hidden="true" icon={entry.icon} size={16} />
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
