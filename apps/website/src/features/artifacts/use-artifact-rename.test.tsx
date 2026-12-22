import { expect, test } from 'bun:test';
import { flushed } from '../../test-support/flushed.ts';
import { installNotices, shownNotices } from '../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useArtifactRename } from './use-artifact-rename.ts';
import { useDriveTreeExpansion } from './use-drive-tree-expansion.ts';

installRealtimeTestDom();
installNotices();

const serverId = 'srv_1';

test('an open folder and the folders open inside it stay open through a rename', async () => {
    const drive = await mountRename('agents/ada/shelf');
    await drive.open('agents/ada/shelf', 'agents/ada/shelf/inner', 'agents/ada/other');
    await drive.rename('crate');
    expect(drive.openFolders()).toContain('agents/ada/crate');
    expect(drive.openFolders()).toContain('agents/ada/crate/inner');

    await drive.settle(({ resolve }) =>
        resolve({ from: 'agents/ada/shelf', moved: [], to: 'agents/ada/crate' })
    );
    expect(drive.openFolders()).toEqual([
        'agents/ada/crate',
        'agents/ada/crate/inner',
        'agents/ada/other',
    ]);
    expect(drive.refused).toEqual([]);
    await drive.unmount();
});

test('a refused rename keeps the folder open and the typed name ready to send again', async () => {
    const drive = await mountRename('agents/bea/shelf');
    await drive.open('agents/bea/shelf', 'agents/bea/shelf/inner');
    await drive.rename('crate');
    expect(drive.typed()).toBe('shelf');

    await drive.settle(({ reject }) => reject(new Error('Not today.')));
    expect(drive.openFolders()).toEqual(['agents/bea/shelf', 'agents/bea/shelf/inner']);
    expect(drive.typed()).toBe('crate');
    expect(drive.refused).toEqual(['agents/bea/crate']);
    expect(shownNotices()).toEqual(['Not today.']);
    await drive.unmount();
});

test('a refused rename onto an open folder leaves both folders open', async () => {
    const drive = await mountRename('agents/cy/shelf');
    await drive.open('agents/cy/shelf', 'agents/cy/crate', 'agents/cy/crate/inner');
    await drive.rename('crate');
    await drive.settle(({ reject }) => reject(new Error('Not today.')));
    expect(drive.openFolders()).toEqual([
        'agents/cy/crate',
        'agents/cy/crate/inner',
        'agents/cy/shelf',
    ]);
    await drive.unmount();
});

test('a refused change of letter case leaves the open folder under its old name', async () => {
    const drive = await mountRename('agents/dee/shelf');
    await drive.open('agents/dee/shelf', 'agents/dee/shelf/inner');
    await drive.rename('Shelf');
    expect(drive.openFolders()).toEqual(['agents/dee/Shelf', 'agents/dee/Shelf/inner']);
    await drive.settle(({ reject }) => reject(new Error('Not today.')));
    expect(drive.openFolders()).toEqual(['agents/dee/shelf', 'agents/dee/shelf/inner']);
    await drive.unmount();
});

type Settle = Pick<ReturnType<typeof Promise.withResolvers<unknown>>, 'reject' | 'resolve'>;

async function mountRename(folder: string) {
    const root = folder.slice(0, folder.lastIndexOf('/'));
    const refused: string[] = [];
    let held: Settle | undefined;
    const { harness, hook, mounted } = await mountCallHook(
        () => ({
            name: useArtifactRename(serverId, { kind: 'folder', path: folder }, (to) =>
                refused.push(to)
            ),
            tree: useDriveTreeExpansion(root, { kind: 'folder', path: root }),
        }),
        (call) => {
            if (call.path !== 'artifact.move') {
                return null;
            }
            const settle = Promise.withResolvers<unknown>();
            held = settle;
            return settle.promise;
        }
    );
    const step = (work: () => void) =>
        harness.act(async () => {
            work();
            await flushed();
        });
    return {
        open: async (...folders: string[]) => {
            for (const path of folders) {
                await step(() => hook().tree.open(path));
            }
        },
        openFolders: () => [...hook().tree.folders.values()].sort(),
        refused,
        rename: async (name: string) => {
            await step(() => hook().name.change(name));
            await step(() => hook().name.rename(`${root}/${name}`));
        },
        settle: (how: (settle: Settle) => void) =>
            step(() => {
                if (!held) {
                    throw new Error('The rename was never sent.');
                }
                how(held);
            }),
        typed: () => hook().name.name,
        unmount: mounted.unmount,
    };
}
