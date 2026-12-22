import { beforeEach, expect, test } from 'bun:test';
import type { WebhookTrigger } from '@haus/api';
import * as React from 'react';
import { forgetFieldDrafts, hasFieldDrafts } from '../../../hooks/field-drafts.ts';
import { flushed } from '../../../test-support/flushed.ts';
import { installNotices } from '../../../test-support/notices.ts';
import { installRealtimeTestDom } from '../../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../../test-support/trpc-call-harness.tsx';
import { useTriggerEdit } from './trigger-edit.ts';
import { testWebhookTrigger } from './trigger.fixture.ts';

installRealtimeTestDom();
beforeEach(forgetFieldDrafts);
installNotices();

test('a Name refused while its sheet was closed says why on return, and holds back nothing else', async () => {
    const answer = Promise.withResolvers<unknown>();
    const sheet = await openTrigger(answer.promise);
    await sheet.act((edit) => edit.title.change('Taken'));
    await sheet.act((edit) => edit.save());
    await sheet.close();
    answer.reject(new Error('That name is taken.'));
    await flushed();

    const again = await openTrigger(answer.promise);
    expect(again.edit().title.value).toBe('Taken');
    expect(again.edit().error).toBe('That name is taken.');

    await again.arrive({ instruction: 'Post the release notes.' });
    expect(again.edit().instruction.value).toBe('Post the release notes.');
    await again.act((edit) => edit.discard());
    expect(hasFieldDrafts()).toBe(false);
    await again.close();
});

async function openTrigger(answer: Promise<unknown>) {
    const { harness, hook, mounted } = await mountCallHook(
        () => {
            const [trigger, setTrigger] = React.useState<WebhookTrigger>(
                testWebhookTrigger('Deploys')
            );
            return { edit: useTriggerEdit('srv_1', 'agt_1', trigger), setTrigger };
        },
        () => answer
    );
    return {
        act: (work: (edit: ReturnType<typeof useTriggerEdit>) => void) =>
            harness.act(async () => work(hook().edit)),
        arrive: (change: { instruction: string }) =>
            harness.act(async () => hook().setTrigger((trigger) => ({ ...trigger, ...change }))),
        close: mounted.unmount,
        edit: () => hook().edit,
    };
}
