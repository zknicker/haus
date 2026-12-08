import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { ArtifactLibraryPage, ArtifactRecord } from '@haus/api';
import * as React from 'react';
import { installFakeDom } from '../../test-support/fake-dom.ts';
import { createCallHarness, type RecordedCall } from '../../test-support/trpc-call-harness.tsx';
import { type ArtifactLibrary, useArtifactLibrary } from './use-artifact-library.ts';

let restoreDom: () => void;
beforeAll(() => {
    restoreDom = installFakeDom();
});
afterAll(() => restoreDom());

test('opening another folder keeps the open folder listed until its first read lands', async () => {
    const harness = await mountLibrary('agents');
    await harness.land('agents', ['art_blippy_note']);
    expect(harness.shown()).toEqual({ files: ['art_blippy_note'], folder: 'agents' });

    await harness.open('agents/tiny');
    expect(harness.shown()).toEqual({ files: ['art_blippy_note'], folder: 'agents' });
    expect(harness.library().hasMore).toBe(false);

    await harness.land('agents/tiny', ['art_tiny_plan']);
    expect(harness.shown()).toEqual({ files: ['art_tiny_plan'], folder: 'agents/tiny' });

    await harness.unmount();
});

test('a quick second hop keeps the last listed folder, not a folder that never landed', async () => {
    const harness = await mountLibrary('agents');
    await harness.land('agents', ['art_blippy_note']);

    await harness.open('agents/tiny');
    await harness.open('agents/blippy');
    expect(harness.shown()).toEqual({ files: ['art_blippy_note'], folder: 'agents' });

    await harness.land('agents/blippy', ['art_blippy_skill']);
    expect(harness.shown()).toEqual({ files: ['art_blippy_skill'], folder: 'agents/blippy' });

    await harness.unmount();
});

test('the first read of a mounted library is blank, never an empty listing', async () => {
    const harness = await mountLibrary('');
    expect(harness.library().artifacts).toBeNull();
    await harness.land('', []);
    expect(harness.shown()).toEqual({ files: [], folder: '' });
    await harness.unmount();
});

async function mountLibrary(initialFolder: string) {
    const reads = new Map<
        string,
        { promise: Promise<ArtifactLibraryPage>; resolve: (page: ArtifactLibraryPage) => void }
    >();
    const read = (prefix: string) => {
        const existing = reads.get(prefix);
        if (existing) {
            return existing;
        }
        let resolve: (page: ArtifactLibraryPage) => void = () => undefined;
        const promise = new Promise<ArtifactLibraryPage>((settle) => {
            resolve = settle;
        });
        const created = { promise, resolve };
        reads.set(prefix, created);
        return created;
    };
    const harness = createCallHarness((call: RecordedCall) => {
        const { prefix } = call.input as { prefix: string };
        return read(prefix).promise;
    });
    const box: { library: ArtifactLibrary | null; open: (folder: string) => void } = {
        library: null,
        open: () => undefined,
    };
    function Probe() {
        const [folder, setFolder] = React.useState(initialFolder);
        box.open = setFolder;
        box.library = useArtifactLibrary('srv_1', {
            creator: null,
            folder,
            kind: 'all',
            query: '',
            sort: { direction: 'desc', order: 'updated' },
        });
        return null;
    }
    const mounted = await harness.mount(<Probe />);
    const library = () => {
        if (!box.library) {
            throw new Error('The library did not mount.');
        }
        return box.library;
    };
    return {
        land: async (prefix: string, ids: readonly string[]) => {
            await harness.act(async () => {
                read(prefix).resolve(libraryPage(ids));
                await Promise.resolve();
            });
        },
        library,
        open: async (folder: string) => {
            await harness.act(async () => {
                box.open(folder);
                await Promise.resolve();
            });
        },
        shown: () => ({
            files: (library().artifacts ?? []).map((artifact) => artifact.artifact_id),
            folder: library().folder,
        }),
        unmount: mounted.unmount,
    };
}

function libraryPage(ids: readonly string[]) {
    const page: ArtifactLibraryPage = {
        artifacts: ids.map((id) => ({ artifact_id: id }) as ArtifactRecord),
        folders: [],
        next_offset: null,
        public_links: {},
        summary: { files: ids.length, files_in_folders: 0, folders: 0, size_bytes: 0 },
    } as unknown as ArtifactLibraryPage;
    return page;
}
