import { beforeEach, expect, test } from 'bun:test';
import * as React from 'react';
import { forgetFieldDrafts, hasFieldDrafts } from '../../hooks/field-drafts.ts';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useProfileDraft } from './profile-edit.tsx';

installRealtimeTestDom();
beforeEach(forgetFieldDrafts);

test('a refused name keeps its text and reason, and leaves the description alone', async () => {
    const answer = Promise.withResolvers<void>();
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [description, setDescription] = React.useState('Keeps the docs honest.');
        const profile = useProfileDraft({
            description,
            displayName: 'Zach',
            draftKey: 'member:usr_1:editProfile',
            onSave: () => answer.promise,
        });
        return { profile, setDescription };
    });
    await harness.act(async () => hook().profile.name.change('Taken'));
    await harness.act(async () => hook().profile.save());
    await harness.act(async () => answer.reject(new Error('That name is taken.')));
    expect(hook().profile.name.value).toBe('Taken');
    expect(hook().profile.error).toBe('That name is taken.');

    await harness.act(async () => hook().setDescription('Runs the releases.'));
    expect(hook().profile.about.value).toBe('Runs the releases.');
    await harness.act(async () => hook().profile.discard());
    expect(hasFieldDrafts()).toBe(false);
    await mounted.unmount();
});
