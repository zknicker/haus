import type { ArtifactCreator } from '@haus/api';
import { SearchField } from '@heroui/react';
import type { ReactNode } from 'react';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { ArtifactDisplayMenu } from './artifact-display-menu.tsx';
import { ArtifactFilterMenu, activeFilterCount } from './artifact-filter-menu.tsx';
import type { ArtifactKindFilter } from './library-params.ts';

export function ArtifactLibraryControls({
    creator,
    fileFilters,
    kind,
    onClearFilters,
    onCreatorChange,
    onKindChange,
    search,
    serverId,
    showView,
    uploadMenu,
}: {
    creator: ArtifactCreator | null;
    fileFilters: boolean;
    kind: ArtifactKindFilter;
    onClearFilters: () => void;
    onCreatorChange: (creator: ArtifactCreator | null) => void;
    onKindChange: (kind: ArtifactKindFilter) => void;
    search: { label: string; onChange: (value: string) => void; value: string } | null;
    serverId: string;
    showView: boolean;
    uploadMenu: ReactNode;
}) {
    const filtering = fileFilters || activeFilterCount(kind, creator) > 0;
    return (
        <TooltipGroup placement="bottom">
            {search ? (
                <SearchField
                    aria-label={search.label}
                    className="w-36 shrink-0 @min-[40rem]/band:w-44"
                    onChange={search.onChange}
                    value={search.value}
                >
                    <SearchField.Group>
                        <SearchField.SearchIcon />
                        <SearchField.Input placeholder="Search" />
                        <SearchField.ClearButton />
                    </SearchField.Group>
                </SearchField>
            ) : null}
            {showView && filtering ? (
                <ArtifactFilterMenu
                    creator={creator}
                    kind={kind}
                    onClearFilters={onClearFilters}
                    onCreatorChange={onCreatorChange}
                    onKindChange={onKindChange}
                    serverId={serverId}
                />
            ) : null}
            {showView ? <ArtifactDisplayMenu /> : null}
            {uploadMenu}
        </TooltipGroup>
    );
}
