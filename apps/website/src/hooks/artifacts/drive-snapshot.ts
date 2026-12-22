import {
    type ArtifactLibraryPage,
    type ArtifactRecord,
    artifactPathIsInside,
    artifactPathKey,
    artifactPathParent,
} from '@haus/api';
import type { InfiniteData, QueryClient, QueryKey } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    type DriveItem,
    heldItem,
    isEmptyPage,
    isSameView,
    type ListingInput,
} from './artifact-listing.ts';

export interface ArtifactPathMove {
    from: string;
    to: string;
}

type ListingData = ArtifactLibraryPage | InfiniteData<ArtifactLibraryPage>;

export type DriveSnapshot = ReturnType<typeof driveSnapshot>;

export function driveSnapshot(queryClient: QueryClient, serverId: string) {
    const listings = loadedListings(queryClient, serverId).map(({ data, input }) => ({
        input,
        pages: listingPages(data),
    }));
    const opened = queryClient
        .getQueriesData<{ artifact: ArtifactRecord }>({
            queryKey: getQueryKey(hausTrpc.artifact.get, { serverId } as never),
        })
        .flatMap(([, data]) => (data ? [data.artifact] : []));
    const files = [
        ...listings.flatMap(({ pages }) => pages.flatMap((p) => p.artifacts)),
        ...opened,
    ];
    const folderPages = (folder: string, view: ListingInput) =>
        listings
            .filter(({ input }) => isSameView(input, view))
            .filter(({ input }) => artifactPathKey(input.prefix ?? '') === artifactPathKey(folder))
            .map(({ pages }) => pages);

    return {
        file: (artifactId: string) => files.find(({ artifact_id }) => artifact_id === artifactId),
        filesIn: (folder: string) => {
            const inside = files.filter(({ path }) => isWithin(path, folder));
            return [...new Map(inside.map((file) => [file.artifact_id, file])).values()];
        },
        folderPages: (folder: string, view: ListingInput) =>
            [...folderPages(folder, view)].sort((a, b) => fileCount(b) - fileCount(a))[0] ?? null,
        item: (path: string) => {
            const held = folderPages(artifactPathParent(path), {})
                .map((pages) => heldItem(pages, path))
                .find((item) => item !== null);
            const file = files.find(
                (known) => artifactPathKey(known.path) === artifactPathKey(path)
            );
            return (held ?? (file ? { file, link: undefined } : null)) satisfies DriveItem | null;
        },
    };
}

export function seedMovedFolders(
    queryClient: QueryClient,
    serverId: string,
    moves: readonly ArtifactPathMove[]
) {
    const seeded: QueryKey[] = [];
    for (const { data, input, queryKey } of loadedListings(queryClient, serverId)) {
        const prefix = movedPath(input.prefix ?? '', moves);
        if (
            prefix === (input.prefix ?? '') ||
            input.query ||
            listingPages(data).every(isEmptyPage)
        ) {
            continue;
        }
        const [path, asked] = queryKey as [unknown, { input: ListingInput }];
        const key = [path, { ...asked, input: { ...asked.input, prefix } }];
        if (queryClient.getQueryData(key) === undefined) {
            queryClient.setQueryData(
                key,
                'pages' in data ? { pageParams: [0], pages: [emptyPage] } : emptyPage
            );
            seeded.push(key);
        }
    }
    return ({ saved }: { saved: boolean }) => {
        for (const queryKey of saved ? [] : seeded) {
            void queryClient.resetQueries({ exact: true, queryKey });
        }
    };
}

export function movedPath(path: string, moves: readonly ArtifactPathMove[]) {
    const move = moves.find(({ from }) => isWithin(path, from));
    return move ? `${move.to}${path.slice(move.from.length)}` : path;
}

export function isWithin(path: string, folder: string) {
    return artifactPathKey(path) === artifactPathKey(folder) || artifactPathIsInside(path, folder);
}

const emptyPage: ArtifactLibraryPage = {
    artifacts: [],
    folders: [],
    next_offset: null,
    public_links: {},
    summary: { files: 0, files_in_folders: 0, folders: 0, size_bytes: 0 },
};

function loadedListings(queryClient: QueryClient, serverId: string) {
    const queries = queryClient
        .getQueryCache()
        .findAll({ queryKey: getQueryKey(hausTrpc.artifact.list, { serverId } as never) });
    return [...queries]
        .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
        .flatMap(({ queryKey, state }) => {
            const data = state.data as ListingData | undefined;
            return data ? [{ data, input: listingInput(queryKey), queryKey }] : [];
        });
}

function listingInput([, asked]: QueryKey) {
    return (asked as { input: ListingInput }).input;
}

function listingPages(data: ListingData) {
    return 'pages' in data ? data.pages : [data];
}

function fileCount(pages: readonly ArtifactLibraryPage[]) {
    return pages.reduce((total, { artifacts }) => total + artifacts.length, 0);
}
