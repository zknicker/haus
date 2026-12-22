import { expect, test } from 'bun:test';
import type { ServerSettings } from '@haus/api';
import { toastQueue } from '@heroui/react';
import { getQueryKey } from '@trpc/react-query';
import { installRealtimeTestDom } from '../test-support/realtime-stream-harness.tsx';
import { mountCallHook, type RecordedCall } from '../test-support/trpc-call-harness.tsx';
import { hausTrpc } from './haus-server.tsx';
import { shown, useInstantWrite } from './instant-write.ts';

installRealtimeTestDom();

const serverId = 'srv_1';
const settingsKey = getQueryKey(hausTrpc.server.settings, { serverId }, 'query');

test('a press shows its value before the Server answers', async () => {
    const page = await mountSwitch();
    await page.press(true);
    expect(page.shows()).toBe(true);
    expect(page.sent()).toEqual([true]);
    await page.answer(0);
    expect(page.shows()).toBe(true);
    await page.unmount();
});

test('a quick second press wins, and the presses between are never sent', async () => {
    const page = await mountSwitch();
    await page.press(true);
    await page.press(false);
    await page.press(true);
    await page.press(false);
    expect(page.shows()).toBe(false);
    expect(page.sent()).toEqual([true]);

    await page.answer(0);
    expect(page.shows()).toBe(false);
    expect(page.sent()).toEqual([true, false]);

    await page.answer(1);
    expect(page.shows()).toBe(false);
    await page.unmount();
});

test('a refused press puts the old value back and says why', async () => {
    const page = await mountSwitch();
    await page.press(true);
    await page.refuse(0, 'Only an Owner can do that.');
    expect(page.shows()).toBe(false);
    expect(page.failure()).toBe('Only an Owner can do that.');

    await page.press(true);
    expect(page.failure()).toBeUndefined();
    expect(page.shows()).toBe(true);
    await page.unmount();
});

test('a refused press says nothing once a later press replaced it', async () => {
    const page = await mountSwitch();
    await page.press(true);
    await page.press(false);
    await page.refuse(0, 'Try again.');
    expect(page.shows()).toBe(false);
    expect(page.failure()).toBeUndefined();
    await page.unmount();
});

test('a refused last press returns to what the Server saved before it', async () => {
    const page = await mountSwitch();
    await page.press(true);
    await page.press(false);
    await page.answer(0);
    await page.refuse(1, 'Try again.');
    expect(page.shows()).toBe(true);
    expect(page.failure()).toBe('Try again.');
    await page.unmount();
});

test('a read that lands mid-save never flickers back', async () => {
    const page = await mountSwitch();
    await page.press(true);
    await page.land({ idleCompaction: false });
    await page.land({ idleCompaction: false });
    await page.answer(0);
    expect(page.rendered[0]).toBe(false);
    expect(new Set(page.rendered.slice(page.rendered.indexOf(true)))).toEqual(new Set([true]));
    await page.unmount();
});

test('a read that lands mid-save is what a refusal restores', async () => {
    const page = await mountSwitch();
    await page.press(true);
    await page.land({ idleCompaction: true });
    await page.press(false);
    await page.answer(0);
    await page.refuse(1, 'Try again.');
    expect(page.shows()).toBe(true);
    await page.unmount();
});

test('a saved press asks for the record again', async () => {
    const page = await mountSwitch();
    await page.press(true);
    expect(page.queryClient.getQueryState(settingsKey)?.isInvalidated).toBe(false);
    await page.answer(0);
    expect(page.queryClient.getQueryState(settingsKey)?.isInvalidated).toBe(true);
    await page.unmount();
});

test('a second press on a versioned record carries the version the first one made', async () => {
    const page = await mountSwitch({ versioned: true });
    await page.press(true);
    await page.press(false);
    await page.answer(0, { version: 8 });
    expect(page.versions).toEqual([7, 8]);
    await page.unmount();
});

test('a refusal that arrives after leaving is said in a toast', async () => {
    const page = await mountSwitch();
    await page.press(true);
    await page.unmount();
    await page.refuse(0, 'Only an Owner can do that.');
    expect(toastQueue.visibleToasts.map(({ content }) => content.description)).toEqual([
        'Only an Owner can do that.',
    ]);
});

type Settle = ReturnType<typeof Promise.withResolvers<unknown>>;

async function mountSwitch({ versioned = false } = {}) {
    const open: { call: RecordedCall; settle: Settle }[] = [];
    const rendered: (boolean | undefined)[] = [];
    const versions: number[] = [];
    const { harness, hook, mounted } = await mountCallHook(
        () => {
            const { client } = hausTrpc.useUtils();
            const { error, write } = useInstantWrite('inline');
            const settings = hausTrpc.server.settings.useQuery({ serverId }, { enabled: false });
            rendered.push(settings.data?.idleCompaction);
            return {
                error,
                press: (idleCompaction: boolean) =>
                    void write({
                        field: 'idleCompaction',
                        record: serverId,
                        send: (expectedVersion) => {
                            versions.push(expectedVersion);
                            return client.server.setIdleCompaction.mutate({
                                idleCompaction,
                                serverId,
                            });
                        },
                        shows: [
                            shown(hausTrpc.server.settings, { serverId }, (current) => ({
                                ...current,
                                idleCompaction,
                            })),
                        ],
                        version: versioned
                            ? {
                                  expected: 7,
                                  of: (answer) =>
                                      (answer as unknown as { version: number }).version,
                              }
                            : undefined,
                    }),
            };
        },
        (call) => {
            const settle = Promise.withResolvers<unknown>();
            open.push({ call, settle });
            return settle.promise;
        },
        (queryClient) => queryClient.setQueryData(settingsKey, { idleCompaction: false })
    );
    const read = () => harness.queryClient.getQueryData<ServerSettings>(settingsKey);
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
        answer: (index: number, answer: unknown = {}) =>
            settled(index, (settle) => settle.resolve(answer)),
        failure: () => hook().error?.message,
        land: (settings: Partial<ServerSettings>) =>
            harness.act(async () => {
                harness.queryClient.setQueryData(settingsKey, (current: ServerSettings) => ({
                    ...current,
                    ...settings,
                }));
            }),
        press: (value: boolean) => harness.act(async () => hook().press(value)),
        queryClient: harness.queryClient,
        refuse: (index: number, message: string) =>
            settled(index, (settle) => settle.reject(new Error(message))),
        rendered,
        sent: () => open.map(({ call }) => (call.input as ServerSettings).idleCompaction),
        shows: () => read()?.idleCompaction,
        unmount: mounted.unmount,
        versions,
    };
}

function flushed() {
    const { promise, resolve } = Promise.withResolvers<void>();
    const channel = new MessageChannel();
    channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
    };
    channel.port2.postMessage(null);
    return promise;
}
