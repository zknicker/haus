import type { ArtifactRecord } from '@haus/api';
import { artifactPathIsInside, artifactPathKey, artifactPathParent } from '@haus/api';
import { formatArtifactBytes } from './artifact-format.ts';
import type { LibraryItem } from './library-items.ts';

export interface BulkDeletePlan {
    deletable: ArtifactRecord[];
    kept: number;
    total: number;
}

export function bulkDeletePlan(
    items: readonly LibraryItem[],
    canDelete: (file: ArtifactRecord) => boolean
): BulkDeletePlan {
    const deletable = items.flatMap((item) =>
        item.kind === 'file' && canDelete(item.file) ? [item.file] : []
    );
    return { deletable, kept: items.length - deletable.length, total: items.length };
}

export function bulkDownloadIsZip(items: readonly LibraryItem[]): boolean {
    return items.length > 1 || items.some((item) => item.kind === 'folder');
}

export function bulkZipSelection(items: readonly LibraryItem[], folder: string) {
    return { paths: items.map((item) => item.path), root: folder };
}

export function bulkMovePaths(paths: readonly string[], folder: string): string[] | null {
    const intoItself = paths.some(
        (path) =>
            folder !== '' &&
            (artifactPathKey(folder) === artifactPathKey(path) ||
                artifactPathIsInside(folder, path))
    );
    if (intoItself) {
        return null;
    }
    const moving = paths.filter(
        (path) => artifactPathKey(artifactPathParent(path)) !== artifactPathKey(folder)
    );
    return moving.length > 0 ? moving : null;
}

export function selectionSummary(items: readonly LibraryItem[]): string {
    const files = items.flatMap((item) => (item.kind === 'file' ? [item.file] : []));
    const folders = items.length - files.length;
    const parts = [`${items.length} selected`];
    if (files.length > 0) {
        parts.push(formatArtifactBytes(files.reduce((sum, file) => sum + file.size_bytes, 0)));
    }
    if (folders > 0 && files.length > 0) {
        parts.push(folders === 1 ? '1 folder' : `${folders} folders`);
    }
    return parts.join(' · ');
}

export function selectionLinks(
    items: readonly LibraryItem[],
    folderLink: (path: string) => string
): string {
    return items
        .map((item) => (item.kind === 'file' ? item.file.stable_url : folderLink(item.path)))
        .join('\n');
}
