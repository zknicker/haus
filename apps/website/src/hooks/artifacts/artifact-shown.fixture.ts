import type {
    ArtifactFolderEntry,
    ArtifactLibraryPage,
    ArtifactListInput,
    ArtifactRecord,
} from '@haus/api';
import { type InfiniteData, type QueryClient, useQueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useArtifactDelete } from './use-artifact-delete.ts';
import { useArtifactMoveMany } from './use-artifact-move-many.ts';
import { useArtifactMove } from './use-artifact-move.ts';

const serverId = 'srv_1';
type Asked = Partial<Omit<ArtifactListInput, 'serverId'>>;

export async function mountDrive() {
    const held: { reject: (error: Error) => void; resolve: (answer: unknown) => void }[] = [];
    const { harness, hook, mounted } = await mountCallHook(
        () => ({
            move: useArtifactMoveMany(serverId),
            queryClient: useQueryClient(),
            remove: useArtifactDelete(serverId),
            rename: useArtifactMove(serverId),
        }),
        () => new Promise((resolve, reject) => held.push({ reject, resolve })),
        (queryClient) => {
            land(queryClient, { prefix: '' }, [], null, [
                folder('shelf-a', 2, 30),
                folder('shelf-b', 1, 30),
            ]);
            land(queryClient, { prefix: 'shelf-a' }, [
                driveFile('shelf-a/apple.md', 10),
                driveFile('shelf-a/banana.md', 20),
            ]);
            land(queryClient, { prefix: 'shelf-b' }, [driveFile('shelf-b/yak.md', 30)]);
        }
    );
    const pages = (prefix: string, asked: Asked = {}) => {
        const key = listingKey({ prefix, ...asked });
        const data = harness.queryClient.getQueryData<InfiniteData<ArtifactLibraryPage>>(key);
        if (!data) {
            throw new Error(`Nothing is loaded for "${prefix}".`);
        }
        return data.pages;
    };
    const settle = async (work: () => unknown) =>
        await React.act(async () => {
            await work();
        });
    return {
        files: (prefix: string, asked?: Asked) =>
            pages(prefix, asked).flatMap((page) => page.artifacts.map(({ filename }) => filename)),
        folders: (prefix: string) =>
            Object.fromEntries(
                (pages(prefix)[0]?.folders ?? []).map(({ file_count, name }) => [name, file_count])
            ),
        isLoaded: (prefix: string, asked: Asked = {}) =>
            harness.queryClient.getQueryData(listingKey({ prefix, ...asked })) !== undefined,
        land: (asked: Asked, files: ArtifactRecord[], nextOffset: number | null = null) =>
            settle(() => land(harness.queryClient, asked, files, nextOffset)),
        move: (path: string, to: string) =>
            settle(() => hook().move([{ kind: 'file', path, revisionId: 'rev_1' }], to)),
        refuse: () => settle(() => held.shift()?.reject(new Error('Not today.'))),
        remove: (path: string) => settle(() => hook().remove(`art_${path}`)),
        rename: (from: string, to: string) =>
            settle(() => {
                hook()
                    .rename({ from, to })
                    .catch(() => undefined);
            }),
        save: (item: { from: string; to: string }) =>
            settle(() => held.shift()?.resolve({ items: [item] })),
        total: (prefix: string, asked?: Asked) => {
            const summary = pages(prefix, asked)[0]?.summary;
            return summary
                ? {
                      files: summary.files + summary.files_in_folders,
                      size: summary.size_bytes,
                  }
                : null;
        },
        unmount: mounted.unmount,
    };
}

function land(
    queryClient: QueryClient,
    asked: Asked,
    artifacts: ArtifactRecord[],
    nextOffset: number | null = null,
    folders: ArtifactFolderEntry[] = []
) {
    const page: ArtifactLibraryPage = {
        artifacts,
        folders,
        next_offset: nextOffset,
        public_links: {},
        summary: {
            files: artifacts.length,
            files_in_folders: folders.reduce((total, entry) => total + entry.file_count, 0),
            folders: folders.length,
            size_bytes: [...artifacts, ...folders].reduce(
                (total, { size_bytes }) => total + size_bytes,
                0
            ),
        },
    };
    queryClient.setQueryData(listingKey(asked), { pageParams: [0], pages: [page] });
}

function listingKey(asked: Asked) {
    return getQueryKey(
        hausTrpc.artifact.list,
        { order: 'name', ...asked, serverId } as ArtifactListInput,
        'infinite'
    );
}

function folder(path: string, fileCount: number, size: number) {
    return {
        file_count: fileCount,
        name: path,
        path,
        size_bytes: size,
        updated_at: '2026-12-22T10:00:00.000Z',
    } satisfies ArtifactFolderEntry;
}

export function driveFile(path: string, size: number) {
    return {
        artifact_id: `art_${path}`,
        author: { type: 'user', user_id: 'usr_1' },
        base_revision_id: null,
        content_type: 'text/markdown',
        created_at: '2026-12-22T10:00:00.000Z',
        creator: { type: 'user', user_id: 'usr_1' },
        filename: path.slice(path.lastIndexOf('/') + 1),
        image: null,
        parent_revision_id: null,
        path,
        revision_id: 'rev_1',
        revision_number: 1,
        sha256: 'a'.repeat(64),
        size_bytes: size,
        stable_url: '',
        task_id: null,
        title: path,
        updated_at: '2026-12-22T10:00:00.000Z',
        version_url: '',
    } satisfies ArtifactRecord;
}
