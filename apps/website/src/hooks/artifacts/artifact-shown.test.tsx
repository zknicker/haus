import { expect, test } from 'bun:test';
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
import { installNotices, shownNotices } from '../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useArtifactDelete } from './use-artifact-delete.ts';
import { useArtifactMoveMany } from './use-artifact-move-many.ts';
import { useArtifactMove } from './use-artifact-move.ts';

installRealtimeTestDom();
installNotices();

const serverId = 'srv_1';
type Asked = Partial<Omit<ArtifactListInput, 'serverId'>>;

test('a moved file shows in its new folder at once, and every count follows it', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-a/apple.md', 'shelf-b');

    expect(drive.files('shelf-a')).toEqual(['banana.md']);
    expect(drive.files('shelf-b')).toEqual(['apple.md', 'yak.md']);
    expect(drive.total('shelf-a')).toEqual({ files: 1, size: 20 });
    expect(drive.total('shelf-b')).toEqual({ files: 2, size: 40 });
    expect(drive.folders('')).toEqual({ 'shelf-a': 1, 'shelf-b': 2 });
    expect(drive.total('')).toEqual({ files: 3, size: 60 });

    await drive.save({ from: 'shelf-a/apple.md', to: 'shelf-b/apple.md' });
    expect(drive.files('shelf-b')).toEqual(['apple.md', 'yak.md']);
    expect(drive.total('shelf-b')).toEqual({ files: 2, size: 40 });
    await drive.unmount();
});

test('a refused move puts the file and both counts back', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-a/apple.md', 'shelf-b');
    await drive.refuse();
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    expect(drive.files('shelf-b')).toEqual(['yak.md']);
    expect(drive.total('shelf-a')).toEqual({ files: 2, size: 30 });
    expect(drive.total('shelf-b')).toEqual({ files: 1, size: 30 });
    expect(drive.folders('')).toEqual({ 'shelf-a': 2, 'shelf-b': 1 });
    await drive.unmount();
});

test('a folder opened mid-move lists the file it is about to hold', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-a/apple.md', 'shelf-c');
    expect(drive.folders('')).toEqual({ 'shelf-a': 1, 'shelf-b': 1, 'shelf-c': 1 });
    await drive.land({ prefix: 'shelf-c' }, []);
    expect(drive.files('shelf-c')).toEqual(['apple.md']);
    expect(drive.total('shelf-c')).toEqual({ files: 1, size: 10 });
    await drive.unmount();
});

test('the last file out takes its folder with it', async () => {
    const drive = await mountDrive();
    await drive.move('shelf-b/yak.md', '');
    expect(drive.folders('')).toEqual({ 'shelf-a': 2 });
    expect(drive.files('')).toEqual(['yak.md']);
    expect(drive.total('')).toEqual({ files: 3, size: 60 });
    await drive.unmount();
});

test('a renamed folder keeps its files on screen under the new name', async () => {
    const drive = await mountDrive();
    await drive.rename('shelf-a', 'shelf-z');
    expect(drive.folders('')).toEqual({ 'shelf-b': 1, 'shelf-z': 2 });
    expect(drive.files('shelf-z')).toEqual(['apple.md', 'banana.md']);
    expect(drive.total('shelf-z')).toEqual({ files: 2, size: 30 });

    await drive.refuse();
    expect(drive.folders('')).toEqual({ 'shelf-a': 2, 'shelf-b': 1 });
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    await drive.unmount();
});

test('a deleted file leaves the count of every folder above it', async () => {
    const drive = await mountDrive();
    await drive.remove('shelf-a/apple.md');
    expect(drive.files('shelf-a')).toEqual(['banana.md']);
    expect(drive.total('shelf-a')).toEqual({ files: 1, size: 20 });
    expect(drive.folders('')).toEqual({ 'shelf-a': 1, 'shelf-b': 1 });
    expect(drive.total('')).toEqual({ files: 2, size: 50 });
    await drive.unmount();
});

test('a refused delete returns its file and says so in a notice', async () => {
    const drive = await mountDrive();
    await drive.remove('shelf-a/apple.md');
    await drive.remove('shelf-b/yak.md');
    await drive.refuse();
    expect(drive.files('shelf-a')).toEqual(['apple.md', 'banana.md']);
    expect(drive.files('shelf-b')).toEqual([]);
    expect(shownNotices()).toEqual(['Not today.']);
    await drive.unmount();
});

test('a paged folder counts a file that belongs past its loaded pages without showing it', async () => {
    const drive = await mountDrive();
    await drive.land({ order: 'name', prefix: 'shelf-b' }, [file('shelf-b/aa.md', 5)], 1);
    await drive.move('shelf-a/banana.md', 'shelf-b');
    expect(drive.files('shelf-b', { order: 'name' })).toEqual(['aa.md']);
    expect(drive.total('shelf-b', { order: 'name' })).toEqual({ files: 2, size: 25 });
    await drive.unmount();
});

test('a filtered folder never gains a file it cannot check', async () => {
    const drive = await mountDrive();
    await drive.land({ kind: 'images', prefix: 'shelf-b' }, []);
    await drive.move('shelf-a/apple.md', 'shelf-b');
    expect(drive.files('shelf-b', { kind: 'images' })).toEqual([]);
    await drive.unmount();
});

async function mountDrive() {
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
                file('shelf-a/apple.md', 10),
                file('shelf-a/banana.md', 20),
            ]);
            land(queryClient, { prefix: 'shelf-b' }, [file('shelf-b/yak.md', 30)]);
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

function file(path: string, size: number) {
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
