import {
    type ArtifactLibraryPage,
    type ArtifactListInput,
    artifactPathBasename,
    artifactPathIsInside,
    artifactPathKey,
    artifactPathParent,
} from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, shownPages } from '../../lib/instant-write.ts';

export interface ArtifactPathMove {
    from: string;
    to: string;
}

export function artifactsMovedShown(serverId: string, moves: readonly ArtifactPathMove[]) {
    return [
        ...listingShown(serverId, (page, input) => ({
            ...page,
            artifacts: page.artifacts.flatMap((artifact) => {
                const path = movedPath(artifact.path, moves);
                if (path === artifact.path) {
                    return [artifact];
                }
                return isListed(path, input)
                    ? [{ ...artifact, filename: artifactPathBasename(path), path }]
                    : [];
            }),
            folders: page.folders.flatMap((folder) => {
                const path = movedPath(folder.path, moves);
                if (path === folder.path) {
                    return [folder];
                }
                return isListed(path, input)
                    ? [{ ...folder, name: artifactPathBasename(path), path }]
                    : [];
            }),
        })),
        shown(hausTrpc.artifact.get, { serverId }, (read) => {
            const path = movedPath(read.artifact.path, moves);
            return path === read.artifact.path
                ? read
                : {
                      ...read,
                      artifact: { ...read.artifact, filename: artifactPathBasename(path), path },
                  };
        }),
    ];
}

export function artifactsRemovedShown(serverId: string, artifactIds: readonly string[]) {
    const removed = new Set(artifactIds);
    return listingShown(serverId, (page) => {
        const artifacts = removeItem(page.artifacts, ({ artifact_id }) => removed.has(artifact_id));
        return artifacts === page.artifacts ? page : { ...page, artifacts };
    });
}

export function publicLinkRemovedShown(serverId: string, artifactId: string) {
    return [
        ...listingShown(serverId, (page) => {
            const { [artifactId]: link, ...public_links } = page.public_links;
            return link ? { ...page, public_links } : page;
        }),
        shown(hausTrpc.artifact.publicLink, { artifact_id: artifactId, serverId }, (read) => ({
            ...read,
            link: null,
        })),
    ];
}

type ListingInput = Partial<Pick<ArtifactListInput, 'prefix' | 'recursive'>>;

function listingShown(
    serverId: string,
    change: (page: ArtifactLibraryPage, input: ListingInput) => ArtifactLibraryPage
) {
    return [
        shown(hausTrpc.artifact.list, { serverId }, change),
        shownPages(hausTrpc.artifact.list, { serverId }, change),
    ];
}

function movedPath(path: string, moves: readonly ArtifactPathMove[]) {
    const move = moves.find(
        ({ from }) =>
            artifactPathKey(path) === artifactPathKey(from) || artifactPathIsInside(path, from)
    );
    return move ? `${move.to}${path.slice(move.from.length)}` : path;
}

function isListed(path: string, { prefix = '', recursive }: ListingInput) {
    return recursive
        ? artifactPathIsInside(path, prefix)
        : artifactPathKey(artifactPathParent(path)) === artifactPathKey(prefix);
}
