import { expect, test } from 'bun:test';
import * as React from 'react';
import { installRealtimeTestDom } from '../../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../../test-support/trpc-call-harness.tsx';
import type { TriggerSheetMode } from './agent-trigger-model.ts';
import { useSecretWhileClosing, useTriggerSecret } from './trigger-secret.ts';
import { testWebhookTrigger } from './trigger.fixture.ts';

installRealtimeTestDom();

const trigger = testWebhookTrigger('Deploys');
const deploys: TriggerSheetMode = { kind: 'detail', trigger };

test('a secret stays while its sheet slides shut, and is gone when the sheet opens again', async () => {
    const sheet = await openSheet();
    await sheet.rotate('shown-once');
    expect(sheet.shows()).toBe('shown-once');

    await sheet.show(null);
    expect(sheet.shows()).toBe('shown-once');
    await sheet.show(deploys);
    expect(sheet.shows()).toBeUndefined();
    await sheet.show(null);
    expect(sheet.shows()).toBeUndefined();
    await sheet.unmount();
});

test('a secret is not kept once its Trigger is gone, even when it arrives late', async () => {
    const sheet = await openSheet();
    await sheet.rotate('shown-once');
    await sheet.show(null);
    expect(sheet.keeps()).toBeUndefined();

    await sheet.rotate('too-late');
    await sheet.show(deploys);
    expect(sheet.keeps()).toBeUndefined();
    expect(sheet.shows()).toBeUndefined();
    await sheet.unmount();
});

async function openSheet() {
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [mode, show] = React.useState<TriggerSheetMode | null>(deploys);
        const { reveal, secret } = useTriggerSecret(mode);
        return { reveal, secret, show, shown: useSecretWhileClosing(mode !== null, secret) };
    });
    return {
        keeps: () => hook().secret?.secret,
        rotate: (secret: string) =>
            harness.act(async () =>
                hook().reveal({
                    curl: 'curl',
                    minted: 'rotated',
                    secret,
                    triggerId: trigger.id,
                    url: trigger.url,
                })
            ),
        show: (mode: TriggerSheetMode | null) => harness.act(async () => hook().show(mode)),
        shows: () => hook().shown?.secret,
        unmount: mounted.unmount,
    };
}
