import { expect, test } from 'bun:test';
import type { CaptainFolders } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { flushed } from '../../test-support/flushed.ts';
import { installNotices } from '../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook, type RecordedCall } from '../../test-support/trpc-call-harness.tsx';
import { captainFolderKey } from './captain-folder-ids.ts';
import { useCaptainFolderActions } from './use-captain-folders.ts';

installRealtimeTestDom();
installNotices();

const serverId = 'srv_1';
const foldersKey = getQueryKey(hausTrpc.captainFolder.list, { serverId }, 'query');
const crew = { agentIds: ['agt_tiny'], id: 'cfd_crew', name: 'Crew' };

test('a change to a new folder is sent with the id the Server gave it', async () => {
    const page = await mountFolders();
    await page.act((folders) => folders.create('Research'));
    const pending = page.folder('Research');
    await page.act((folders) => folders.move('agt_tiny', pending.id));
    await page.act((folders) => folders.rename(pending.id, 'Reading'));
    expect(page.shows()).toEqual({ Crew: [], Reading: ['agt_tiny'] });
    expect(page.sent()).toEqual(['captainFolder.create']);

    const made = { agentIds: [], id: 'cfd_new', name: 'Research' };
    await page.answer(0, [crew, made]);
    expect(page.shows()).toEqual({ Crew: [], Reading: ['agt_tiny'] });
    expect(page.input(1)).toMatchObject({ agentId: 'agt_tiny', folderId: 'cfd_new' });

    const moved = { ...made, agentIds: ['agt_tiny'] };
    await page.answer(1, [{ ...crew, agentIds: [] }, moved]);
    expect(page.input(2)).toMatchObject({ folderId: 'cfd_new', name: 'Reading' });
    await page.unmount();
});

test('a new folder keeps its place on screen when its id arrives', async () => {
    const page = await mountFolders();
    await page.act((folders) => folders.create('Research'));
    const pending = page.folder('Research');
    await page.answer(0, [crew, { agentIds: [], id: 'cfd_kept', name: 'Research' }]);
    expect(page.folder('Research').id).toBe('cfd_kept');
    expect(captainFolderKey('cfd_kept')).toBe(captainFolderKey(pending.id));
    await page.unmount();
});

test('a refused folder takes the changes made to it along, and asks what is there', async () => {
    const page = await mountFolders();
    await page.act((folders) => folders.create('Research'));
    await page.act((folders) => folders.move('agt_tiny', page.folder('Research').id));
    await page.refuse(0);
    expect(page.shows()).toEqual({ Crew: ['agt_tiny'] });
    expect(page.sent()).toEqual(['captainFolder.create', 'captainFolder.list']);
    await page.unmount();
});

type Settle = ReturnType<typeof Promise.withResolvers<unknown>>;

async function mountFolders() {
    const open: { call: RecordedCall; settle: Settle }[] = [];
    const { harness, hook, mounted } = await mountCallHook(
        () => useCaptainFolderActions(serverId),
        (call) => {
            const settle = Promise.withResolvers<unknown>();
            open.push({ call, settle });
            return settle.promise;
        },
        (queryClient) => queryClient.setQueryData(foldersKey, { folders: [crew] })
    );
    const folders = () => harness.queryClient.getQueryData<CaptainFolders>(foldersKey)?.folders;
    const settled = (index: number, how: (settle: Settle) => void) =>
        harness.act(async () => {
            const call = open[index];
            if (!call) {
                throw new Error(`Call ${index} was never sent.`);
            }
            how(call.settle);
            await flushed();
        });

    return {
        act: (work: (actions: ReturnType<typeof useCaptainFolderActions>) => void) =>
            harness.act(async () => work(hook())),
        answer: (index: number, next: CaptainFolders['folders']) =>
            settled(index, (settle) => settle.resolve({ folders: next })),
        folder: (name: string) => {
            const found = folders()?.find((folder) => folder.name === name);
            if (!found) {
                throw new Error(`No folder is shown as ${name}.`);
            }
            return found;
        },
        input: (index: number) => open[index]?.call.input,
        refuse: (index: number) =>
            settled(index, (settle) => settle.reject(new Error('Try again.'))),
        sent: () => open.map(({ call }) => call.path),
        shows: () =>
            Object.fromEntries((folders() ?? []).map((folder) => [folder.name, folder.agentIds])),
        unmount: mounted.unmount,
    };
}
