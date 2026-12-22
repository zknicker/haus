import {
    type ArtifactFolderEntry,
    type ArtifactLibraryPage,
    type ArtifactListInput,
    type ArtifactListSummary,
    type ArtifactPublicLink,
    type ArtifactRecord,
    artifactPathBasename,
    artifactPathIsInside,
    artifactPathKey,
} from '@haus/api';
import { hashKey } from '@tanstack/react-query';
import { artifactOrder } from './artifact-order.ts';

export type ListingInput = Partial<ArtifactListInput>;
type Pages = ArtifactLibraryPage[];

export type DriveItem =
    | { file: ArtifactRecord; link: ArtifactPublicLink | undefined }
    | { folder: ArtifactFolderEntry };

export function childAt(path: string, prefix = '') {
    if (!artifactPathIsInside(path, prefix)) {
        return null;
    }
    const start = prefix ? prefix.length + 1 : 0;
    const slash = path.indexOf('/', start);
    return slash < 0 ? { isDirect: true, path } : { isDirect: false, path: path.slice(0, slash) };
}

export function isWholeListing({ creator, kind = 'all', query = '' }: ListingInput) {
    return !creator && kind === 'all' && query === '';
}

export function isSameView(a: ListingInput, b: ListingInput) {
    return hashKey([viewOf(a)]) === hashKey([viewOf(b)]);
}

export function isEmptyPage({ artifacts, folders }: ArtifactLibraryPage) {
    return artifacts.length === 0 && folders.length === 0;
}

export function heldItem(pages: Pages, path: string) {
    const key = artifactPathKey(path);
    for (const page of pages) {
        const file = page.artifacts.find((artifact) => artifactPathKey(artifact.path) === key);
        if (file) {
            return { file, link: page.public_links[file.artifact_id] } satisfies DriveItem;
        }
    }
    const folder = folderAt(pages, path);
    return folder ? ({ folder } satisfies DriveItem) : null;
}

export function itemAtPath(item: DriveItem, path: string) {
    return (
        'file' in item
            ? { ...item, file: fileAtPath(item.file, path) }
            : { folder: { ...item.folder, name: artifactPathBasename(path), path } }
    ) satisfies DriveItem;
}

export function fileAtPath(file: ArtifactRecord, path: string) {
    if (path === file.path) {
        return file;
    }
    const filename = artifactPathBasename(path);
    return { ...file, filename, path, title: file.title === file.filename ? filename : file.title };
}

export function removeListed(pages: Pages, item: DriveItem, prefix?: string) {
    const listed =
        'file' in item
            ? pages.map((page) => ({
                  ...page,
                  artifacts: page.artifacts.filter(
                      ({ artifact_id }) => artifact_id !== item.file.artifact_id
                  ),
              }))
            : withFolders(
                  pages,
                  (pages[0]?.folders ?? []).filter(({ path }) => !samePath(path, item.folder.path))
              );
    return counted(listed, item, prefix, -1);
}

export function insertListed(pages: Pages, item: DriveItem, input: ListingInput) {
    const listed =
        'file' in item
            ? withFile(pages, item, input)
            : withFolders(
                  pages,
                  [...(pages[0]?.folders ?? []), item.folder].sort((a, b) =>
                      b.updated_at.localeCompare(a.updated_at)
                  )
              );
    return counted(listed, item, input.prefix, 1);
}

export function lowerFolder(pages: Pages, path: string, item: DriveItem, input: ListingInput) {
    const folder = folderAt(pages, path);
    if (!folder) {
        return pages;
    }
    const gone = weightOf(item);
    const rest = removeListed(pages, { folder }, input.prefix);
    const file_count = folder.file_count - gone.file_count;
    const size_bytes = Math.max(0, folder.size_bytes - gone.size_bytes);
    return file_count > 0
        ? insertListed(rest, { folder: { ...folder, file_count, size_bytes } }, input)
        : rest;
}

export function raiseFolder(pages: Pages, path: string, item: DriveItem, input: ListingInput) {
    const folder = folderAt(pages, path);
    const added = weightOf(item);
    if (!folder) {
        return insertListed(
            pages,
            { folder: { ...added, name: artifactPathBasename(path), path } },
            input
        );
    }
    const raised = {
        ...folder,
        file_count: folder.file_count + added.file_count,
        size_bytes: folder.size_bytes + added.size_bytes,
        updated_at: folder.updated_at > added.updated_at ? folder.updated_at : added.updated_at,
    };
    return insertListed(removeListed(pages, { folder }, input.prefix), { folder: raised }, input);
}

function viewOf({ creator, kind = 'all', query = '', recursive = false }: ListingInput) {
    return { creator, kind, query, recursive };
}

function folderAt(pages: Pages, path: string) {
    return pages[0]?.folders.find((folder) => samePath(folder.path, path));
}

function withFolders(pages: Pages, folders: ArtifactFolderEntry[]) {
    return pages.map((page, index) => (index === 0 ? { ...page, folders } : page));
}

function withFile(
    pages: Pages,
    { file, link }: Extract<DriveItem, { file: ArtifactRecord }>,
    input: ListingInput
) {
    const order = artifactOrder(input);
    const isAfter = (artifact: ArtifactRecord) => order(artifact, file) > 0;
    const home = pages.findIndex(({ artifacts }) => artifacts.some(isAfter));
    if (home < 0 && pages.at(-1)?.next_offset !== null) {
        return pages;
    }
    const target = home < 0 ? pages.length - 1 : home;
    return pages.map((page, index) => {
        if (index !== target) {
            return page;
        }
        const place = page.artifacts.findIndex(isAfter);
        const at = place < 0 ? page.artifacts.length : place;
        return {
            ...page,
            artifacts: [...page.artifacts.slice(0, at), file, ...page.artifacts.slice(at)],
            public_links: link
                ? { ...page.public_links, [file.artifact_id]: link }
                : page.public_links,
        };
    });
}

function counted(pages: Pages, item: DriveItem, prefix: string | undefined, sign: 1 | -1) {
    const { file_count, size_bytes } = weightOf(item);
    const isDirectFile = 'file' in item && childAt(item.file.path, prefix)?.isDirect;
    const change: ArtifactListSummary = {
        files: isDirectFile ? 1 : 0,
        files_in_folders: isDirectFile ? 0 : file_count,
        folders: 'folder' in item ? 1 : 0,
        size_bytes,
    };
    const add = (from: ArtifactListSummary, key: keyof ArtifactListSummary) =>
        Math.max(0, from[key] + sign * change[key]);
    return pages.map((page, index) =>
        index === 0
            ? {
                  ...page,
                  summary: {
                      files: add(page.summary, 'files'),
                      files_in_folders: add(page.summary, 'files_in_folders'),
                      folders: add(page.summary, 'folders'),
                      size_bytes: add(page.summary, 'size_bytes'),
                  },
              }
            : page
    );
}

function weightOf(item: DriveItem) {
    const { size_bytes, updated_at } = 'file' in item ? item.file : item.folder;
    return {
        file_count: 'file' in item ? 1 : item.folder.file_count,
        size_bytes,
        updated_at,
    };
}

function samePath(a: string, b: string) {
    return artifactPathKey(a) === artifactPathKey(b);
}
