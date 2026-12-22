import { expect, test } from 'bun:test';
import { installRealtimeTestDom } from '../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../test-support/trpc-call-harness.tsx';
import { forgetFieldDrafts, hasFieldDrafts } from './field-drafts.ts';
import { useFieldDraft } from './use-field-draft.ts';

installRealtimeTestDom();

test('text put back by the last account’s page is not kept for the next account', async () => {
    const { harness, hook, mounted } = await mountCallHook(() =>
        useFieldDraft('issue:iss_1:comment', '')
    );
    const lastAccount = hook();
    await harness.act(async () => lastAccount.change('Only for me'));
    expect(hook().value).toBe('Only for me');

    await harness.act(async () => forgetFieldDrafts());
    expect(hook().value).toBe('');
    await harness.act(async () => lastAccount.change('Only for me'));
    expect(hook().value).toBe('');
    expect(hasFieldDrafts()).toBe(false);

    await harness.act(async () => hook().change('Mine'));
    expect(hook().value).toBe('Mine');
    await harness.act(async () => hook().revert());
    await mounted.unmount();
});
