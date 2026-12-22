import { expect, test } from 'bun:test';
import type { Reminder } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { flushed } from '../../test-support/flushed.ts';
import { installNotices, shownNotices } from '../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useReminderCancel } from './use-reminder-cancel.ts';
import { useTriggerDelete } from './use-trigger-delete.ts';

installRealtimeTestDom();
installNotices();

const serverId = 'srv_1';
const triggersKey = getQueryKey(hausTrpc.trigger.list, { serverId }, 'query');
const remindersKey = getQueryKey(hausTrpc.reminder.list, { serverId }, 'query');

test('a deleted Trigger leaves at once, and a late refusal returns only that one', async () => {
    const page = await mountAutomations();
    await page.deleteTrigger('trg_alpha');
    await page.deleteTrigger('trg_beta');
    expect(page.triggers()).toEqual([]);

    await page.refuse('trg_alpha');
    expect(page.triggers()).toEqual(['trg_alpha']);
    expect(shownNotices()).toEqual(['Not today.']);
    await page.unmount();
});

test('a cancelled reminder leaves at once, and a late refusal returns only that one', async () => {
    const page = await mountAutomations();
    await page.cancelReminder('rem_one');
    await page.cancelReminder('rem_two');
    expect(page.scheduled()).toEqual([]);

    await page.refuse('rem_one');
    expect(page.scheduled()).toEqual(['rem_one']);
    expect(shownNotices()).toEqual(['Not today.']);
    await page.unmount();
});

async function mountAutomations() {
    const held = new Map<string, (refusal: Error) => void>();
    const { harness, hook, mounted } = await mountCallHook(
        () => ({
            cancel: useReminderCancel(serverId),
            remove: useTriggerDelete(serverId, 'agt_1'),
        }),
        (call) => {
            const { reminderId, triggerId } = call.input as Record<string, string | undefined>;
            const { promise, reject } = Promise.withResolvers<unknown>();
            held.set(reminderId ?? triggerId ?? call.path, reject);
            return promise;
        },
        (queryClient) => {
            queryClient.setQueryData(triggersKey, [{ id: 'trg_alpha' }, { id: 'trg_beta' }]);
            queryClient.setQueryData(remindersKey, [
                { id: 'rem_one', status: 'scheduled', version: 1 },
                { id: 'rem_two', status: 'scheduled', version: 1 },
            ]);
        }
    );
    const step = (work: () => void) =>
        harness.act(async () => {
            work();
            await flushed();
        });
    return {
        cancelReminder: (id: string) => step(() => hook().cancel({ id, version: 1 })),
        deleteTrigger: (id: string) => step(() => void hook().remove(id)),
        refuse: (id: string) => step(() => held.get(id)?.(new Error('Not today.'))),
        scheduled: () =>
            harness.queryClient
                .getQueryData<Pick<Reminder, 'id' | 'status'>[]>(remindersKey)
                ?.filter(({ status }) => status === 'scheduled')
                .map(({ id }) => id),
        triggers: () =>
            harness.queryClient.getQueryData<{ id: string }[]>(triggersKey)?.map(({ id }) => id),
        unmount: mounted.unmount,
    };
}
