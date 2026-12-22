import {
    type ArtifactLibraryPage,
    type ArtifactRecord,
    artifactPathBasename,
    artifactPathIsInside,
} from '@haus/api';
import {
    childAt,
    type DriveItem,
    fileAtPath,
    heldItem,
    insertListed,
    isWholeListing,
    itemAtPath,
    type ListingInput,
    lowerFolder,
    raiseFolder,
    removeListed,
} from './artifact-listing.ts';
import { artifactOrder } from './artifact-order.ts';
import {
    type ArtifactPathMove,
    type DriveSnapshot,
    isWithin,
    movedPath,
} from './drive-snapshot.ts';

type Pages = ArtifactLibraryPage[];

export function moveInListing(
    pages: Pages,
    input: ListingInput,
    move: ArtifactPathMove,
    snapshot: DriveSnapshot
) {
    const { from, to } = move;
    const prefix = input.prefix ?? '';
    if (input.recursive) {
        return moveInTree(pages, input, move, snapshot);
    }
    if (isWithin(prefix, from)) {
        return isWithin(prefix, to) ? renamePages(pages, move) : emptyPages(pages);
    }
    if (isWithin(prefix, to)) {
        return fillFolder(pages, input, move, snapshot);
    }
    const source = childAt(from, prefix);
    const target = childAt(to, prefix);
    if (source?.isDirect) {
        const held = heldItem(pages, from);
        if (!held) {
            return pages;
        }
        const rest = removeListed(pages, held, prefix);
        return target ? place(rest, input, target, itemAtPath(held, to)) : rest;
    }
    const known = isWholeListing(input) ? snapshot.item(from) : null;
    if (!(known && (source || target))) {
        return pages;
    }
    const rest = source ? lowerFolder(pages, source.path, known, input) : pages;
    return target ? place(rest, input, target, itemAtPath(known, to)) : rest;
}

function place(
    pages: Pages,
    input: ListingInput,
    target: { isDirect: boolean; path: string },
    item: DriveItem
) {
    if (!target.isDirect) {
        return raiseFolder(pages, target.path, item, input);
    }
    return heldItem(pages, target.path) ? pages : insertListed(pages, item, input);
}

function moveInTree(
    pages: Pages,
    input: ListingInput,
    move: ArtifactPathMove,
    snapshot: DriveSnapshot
) {
    const prefix = input.prefix ?? '';
    const isInsideAfter = ({ path }: ArtifactRecord) =>
        artifactPathIsInside(movedPath(path, [move]), prefix);
    const listed = pages.flatMap(({ artifacts }) => artifacts);
    const kept = listed
        .filter((file) => isWithin(file.path, move.from) && !isInsideAfter(file))
        .reduce(
            (current, file) => removeListed(current, { file, link: undefined }, prefix),
            renamePages(pages, move)
        );
    if (!isWholeListing(input)) {
        return kept;
    }
    const listedIds = new Set(listed.map(({ artifact_id }) => artifact_id));
    return snapshot
        .filesIn(move.from)
        .filter(
            (file) =>
                !(listedIds.has(file.artifact_id) || artifactPathIsInside(file.path, prefix)) &&
                isInsideAfter(file)
        )
        .reduce(
            (current, file) =>
                insertListed(current, { file: renamedFile(file, move), link: undefined }, input),
            kept
        );
}

function fillFolder(
    pages: Pages,
    input: ListingInput,
    { from, to }: ArtifactPathMove,
    snapshot: DriveSnapshot
) {
    const known = snapshot.folderPages(`${from}${(input.prefix ?? '').slice(to.length)}`);
    if (!(known && isWholeListing(input) && pages.every(isEmptyPage))) {
        return pages;
    }
    const filled = renamePages(known, { from, to });
    const [first] = filled;
    return first
        ? [
              {
                  ...first,
                  artifacts: filled
                      .flatMap(({ artifacts }) => artifacts)
                      .sort(artifactOrder(input)),
                  next_offset: null,
                  public_links: Object.assign({}, ...filled.map((page) => page.public_links)),
              },
          ]
        : pages;
}

function emptyPages(pages: Pages) {
    return pages.every(isEmptyPage)
        ? pages
        : pages.map((page) => ({
              ...page,
              artifacts: [],
              folders: [],
              next_offset: null,
              public_links: {},
              summary: { files: 0, files_in_folders: 0, folders: 0, size_bytes: 0 },
          }));
}

function isEmptyPage({ artifacts, folders }: ArtifactLibraryPage) {
    return artifacts.length === 0 && folders.length === 0;
}

function renamePages(pages: Pages, move: ArtifactPathMove) {
    const isMoved = ({ path }: { path: string }) => isWithin(path, move.from);
    if (!pages.some(({ artifacts, folders }) => artifacts.some(isMoved) || folders.some(isMoved))) {
        return pages;
    }
    return pages.map((page) => ({
        ...page,
        artifacts: page.artifacts.map((file) => renamedFile(file, move)),
        folders: page.folders.map((folder) => {
            const path = movedPath(folder.path, [move]);
            return path === folder.path
                ? folder
                : { ...folder, name: artifactPathBasename(path), path };
        }),
    }));
}

function renamedFile(file: ArtifactRecord, move: ArtifactPathMove) {
    return fileAtPath(file, movedPath(file.path, [move]));
}
