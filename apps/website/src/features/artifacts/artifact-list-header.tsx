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

/**
 * The list's column headers over the rows' column boxes: Name, then the
 * detail column, Modified, and Size (each shown once the library is wide
 * enough for it), and room for the ⋮ menu. The detail column reads Files
 * while the list holds only folders and Updated by once it holds files; the
 * theme picks the label from the rows below, so the header must stay the
 * list's sibling. Pressing a header sorts by it; pressing the sorted one
 * flips its direction, Finder's way. A plain group, not a fieldset: a
 * fieldset lays its flex items out in an anonymous content box of its own
 * height, so they sat at the top of the 32px row instead of on its midline.
 */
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
