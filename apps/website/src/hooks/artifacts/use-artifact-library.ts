import type {
    ArtifactCreator,
    ArtifactFolderEntry,
    ArtifactLibraryPage,
    ArtifactListInput,
} from '@haus/api';
import { infiniteQueryOptions, keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export interface ArtifactLibraryFilters {
    creator: ArtifactCreator | null;
    folder: string;
    kind: ArtifactListInput['kind'];
    query: string;
    sort: Pick<ArtifactListInput, 'direction' | 'order'>;
}

export function artifactLibraryQueryOptions(
    { client }: Pick<ReturnType<typeof hausTrpc.useUtils>, 'client'>,
    serverId: string,
    filters: ArtifactLibraryFilters
) {
    const input = libraryInput(serverId, filters);
    return infiniteQueryOptions({
        ...queryPolicy.syncedSnapshot,
        getNextPageParam: (lastPage: ArtifactLibraryPage) => lastPage.next_offset ?? undefined,
        initialPageParam: 0,
        queryFn: async ({ pageParam }) =>
            await client.artifact.list.query({ ...input, offset: pageParam }),
        queryKey: getQueryKey(hausTrpc.artifact.list, input, 'infinite'),
    });
}

export function useArtifactLibrary(
    serverId: string,
    filters: ArtifactLibraryFilters,
    options: { enabled?: boolean } = {}
) {
    const utils = hausTrpc.useUtils();
    const input = libraryInput(serverId, filters);
    const result = useInfiniteQuery({
        ...artifactLibraryQueryOptions(utils, serverId, filters),
        enabled: options.enabled ?? true,
        placeholderData: keepPreviousData,
    });
    const pages = result.data?.pages;
    const artifacts = React.useMemo(() => dedupeArtifacts(pages), [pages]);
    const publicLinks = React.useMemo(
        () => Object.assign({}, ...(pages ?? []).map((page) => page.public_links)),
        [pages]
    );
    const folders: ArtifactFolderEntry[] = pages?.[0]?.folders ?? [];
    const [listed, setListed] = React.useState(input.prefix);
    if (result.data && !result.isPlaceholderData && listed !== input.prefix) {
        setListed(input.prefix);
    }

    return {
        artifacts: result.data ? artifacts : null,
        error: result.error,
        folder: result.isPlaceholderData ? listed : input.prefix,
        folders,
        hasMore: result.hasNextPage && !result.isPlaceholderData,
        isFetchingMore: result.isFetchingNextPage,
        loadAll: async (limit: number) => {
            let current = result;
            while (current.hasNextPage && dedupeArtifacts(current.data?.pages).length < limit) {
                current = await current.fetchNextPage();
                if (current.isError) {
                    return;
                }
            }
        },
        loadMore: () => void result.fetchNextPage(),
        publicLinks,
        summary: pages?.[0]?.summary ?? null,
    };
}

export type ArtifactLibrary = ReturnType<typeof useArtifactLibrary>;

function libraryInput(serverId: string, filters: ArtifactLibraryFilters) {
    const query = filters.query.trim();
    return {
        ...(filters.creator ? { creator: filters.creator } : {}),
        kind: filters.kind,
        direction: filters.sort.direction,
        order: filters.sort.order,
        prefix: filters.folder,
        query,
        recursive: query !== '',
        serverId,
    };
}

function dedupeArtifacts(pages: readonly ArtifactLibraryPage[] | undefined) {
    const seen = new Set<string>();
    return (pages ?? [])
        .flatMap((page) => page.artifacts)
        .filter((artifact) => {
            if (seen.has(artifact.artifact_id)) {
                return false;
            }
            seen.add(artifact.artifact_id);
            return true;
        });
}
