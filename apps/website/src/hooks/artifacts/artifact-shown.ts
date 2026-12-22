import type { ArtifactLibraryPage } from '@haus/api';
import type { InfiniteData } from '@tanstack/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { type Shown, shown, shownPages } from '../../lib/instant-write.ts';
import {
    childAt,
    fileAtPath,
    isWholeListing,
    type ListingInput,
    lowerFolder,
    removeListed,
} from './artifact-listing.ts';
import { type ArtifactPathMove, type DriveSnapshot, movedPath } from './drive-snapshot.ts';
import { moveInListing } from './moved-listing.ts';

type Pages = ArtifactLibraryPage[];

export function artifactsMovedShown(
    serverId: string,
    moves: readonly ArtifactPathMove[],
    snapshot: DriveSnapshot
) {
    return [
        ...listingShown(serverId, (pages, input) =>
            moves.reduce((current, move) => moveInListing(current, input, move, snapshot), pages)
        ),
        shown(hausTrpc.artifact.get, { serverId }, (read) => {
            const artifact = fileAtPath(read.artifact, movedPath(read.artifact.path, moves));
            return artifact === read.artifact ? read : { ...read, artifact };
        }),
    ];
}

export function artifactsRemovedShown(
    serverId: string,
    artifactIds: readonly string[],
    snapshot: DriveSnapshot
) {
    return listingShown(serverId, (pages, input) =>
        artifactIds.reduce(
            (current, artifactId) => removeInListing(current, input, artifactId, snapshot),
            pages
        )
    );
}

export function publicLinkRemovedShown(serverId: string, artifactId: string) {
    return [
        ...listingShown(serverId, (pages) =>
            pages.some(({ public_links }) => public_links[artifactId])
                ? pages.map((page) => {
                      const { [artifactId]: _link, ...public_links } = page.public_links;
                      return { ...page, public_links };
                  })
                : pages
        ),
        shown(hausTrpc.artifact.publicLink, { artifact_id: artifactId, serverId }, (read) => ({
            ...read,
            link: null,
        })),
    ];
}

function removeInListing(
    pages: Pages,
    input: ListingInput,
    artifactId: string,
    snapshot: DriveSnapshot
) {
    const listed = pages
        .flatMap(({ artifacts }) => artifacts)
        .find(({ artifact_id }) => artifact_id === artifactId);
    if (listed) {
        return removeListed(pages, { file: listed, link: undefined }, input.prefix);
    }
    const file = snapshot.file(artifactId);
    const child = file ? childAt(file.path, input.prefix) : null;
    return file && child && !child.isDirect && !input.recursive && isWholeListing(input)
        ? lowerFolder(pages, child.path, { file, link: undefined }, input)
        : pages;
}

function listingShown(serverId: string, change: (pages: Pages, input: ListingInput) => Pages) {
    const single = shown(hausTrpc.artifact.list, { serverId }, (page, input) => {
        const pages = [page];
        const next = change(pages, input);
        return next === pages ? page : (next[0] ?? page);
    });
    const paged = shownPages(hausTrpc.artifact.list, { serverId }, (page) => page);
    return [
        single,
        {
            change: (data, [, asked]) => {
                const loaded = data as InfiniteData<ArtifactLibraryPage>;
                const pages = change(loaded.pages, (asked as { input: ListingInput }).input);
                return pages === loaded.pages ? loaded : { ...loaded, pages };
            },
            queryKey: paged.queryKey,
        } satisfies Shown,
    ];
}
