import type { BandCrumb } from '../shell/band-trail.ts';
import { artifactFolderCrumbs } from './drive-folders.ts';
import { driveFolderLabel } from './drive-places.ts';
import { type ArtifactLibraryView, libraryHref } from './library-params.ts';
import { libraryDragType } from './use-library-drop.ts';

export interface LibraryTrailDrop {
    canMoveInto: (folder: string) => boolean;
    moveInto: (folder: string) => void;
}

export function libraryTrail(
    slug: string,
    view: ArtifactLibraryView,
    drag: LibraryTrailDrop,
    agentName: (handle: string) => string | undefined
) {
    const crumbs = artifactFolderCrumbs(view.folder);
    if (crumbs.length === 0) {
        return [] satisfies BandCrumb[];
    }
    const crumb = (folder: string) =>
        ({
            drop: {
                accepts: (types) => types.includes(libraryDragType) && drag.canMoveInto(folder),
                onDrop: () => drag.moveInto(folder),
            },
            href: libraryHref(slug, { ...view, folder }),
            label: driveFolderLabel(folder, agentName),
        }) satisfies BandCrumb;
    return [
        crumb(''),
        ...crumbs.slice(0, -1).map((entry) => crumb(entry.path)),
    ] satisfies BandCrumb[];
}
