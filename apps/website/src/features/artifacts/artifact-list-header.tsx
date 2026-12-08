import { Button } from '@heroui/react';
import { ArrowDown01Icon, ArrowUp01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import {
    type LibrarySortKey,
    librarySortKeys,
    nextLibrarySort,
    setArtifactLibrarySort,
    useArtifactLibrarySort,
} from './library-sort.ts';

export function ArtifactListHeader() {
    const sort = useArtifactLibrarySort();
    const header = (by: LibrarySortKey) => {
        const label = librarySortKeys.find((entry) => entry.id === by)?.label ?? by;
        const active = sort.by === by;
        const direction = sort.direction === 'asc' ? 'ascending' : 'descending';
        return (
            <Button
                aria-label={active ? `${label}, sorted ${direction}` : `Sort by ${label}`}
                data-active={active || undefined}
                onPress={() => setArtifactLibrarySort(nextLibrarySort(sort, by))}
                size="sm"
                variant="ghost"
            >
                {label}
                {active ? (
                    <Icon
                        aria-hidden="true"
                        icon={sort.direction === 'asc' ? ArrowUp01Icon : ArrowDown01Icon}
                        size={12}
                    />
                ) : null}
            </Button>
        );
    };
    return (
        <div aria-label="Sort files" className="artifact-list-header" role="group">
            <span className="artifact-list-header__name">{header('name')}</span>
            <span className="artifact-column artifact-column--detail">
                <span className="artifact-column__files">Files</span>
                <span className="artifact-column__author">Updated by</span>
            </span>
            <span className="artifact-column artifact-column--modified">{header('modified')}</span>
            <span className="artifact-column artifact-column--size">{header('size')}</span>
            <span aria-hidden="true" className="artifact-column artifact-column--menu" />
        </div>
    );
}
