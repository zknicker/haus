import { expect, test } from 'bun:test';
import type { PullRequestMergeResult, PullRequestPage } from '@haus/api';
import { toastQueue } from '@heroui/react';
import * as React from 'react';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook, type RecordedCall } from '../../test-support/trpc-call-harness.tsx';
import { testPullRequestPage } from './pull-request.fixture.ts';
import { useMergeDialog } from './use-merge-dialog.ts';

installRealtimeTestDom();

const branchChanged = [
    'The branch changed since you opened this page. Check it again, then merge.',
];

test('merging sends the commit that was on the page when the dialog opened', async () => {
    const dialog = await mountDialog(() => ({ kind: 'merged' }));
    await dialog.act(({ setIsOpen }) => setIsOpen(true));
    expect(dialog.current().isOpen).toBe(true);
    await dialog.act(({ confirm }) => confirm());
    expect(dialog.merged()).toEqual(['seen']);
    expect(dialog.current().isOpen).toBe(false);
    expect(dialog.toasts()).toEqual([]);
    await dialog.unmount();
});

test('a push while the dialog is open closes it before anything can merge', async () => {
    const dialog = await mountDialog(() => ({ kind: 'merged' }));
    await dialog.act(({ setIsOpen }) => setIsOpen(true));
    await dialog.show(pageAt('unseen'));
    expect(dialog.current().isOpen).toBe(false);
    expect(dialog.toasts()).toEqual(branchChanged);
    await dialog.act(({ confirm }) => confirm());
    expect(dialog.merged()).toEqual([]);
    await dialog.show(pageAt('seen'));
    expect(dialog.current().isOpen).toBe(false);
    await dialog.unmount();
});

test('a push that leaves GitHub still checking closes the dialog too', async () => {
    const dialog = await mountDialog(() => ({ kind: 'merged' }));
    await dialog.act(({ setIsOpen }) => setIsOpen(true));
    await dialog.show({ ...pageAt('unseen'), mergeability: { state: 'checking' } });
    expect(dialog.current()).toMatchObject({ canMerge: false, isOpen: false });
    await dialog.show(pageAt('unseen'));
    expect(dialog.current()).toMatchObject({ canMerge: true, isOpen: false });
    await dialog.unmount();
});

test('when GitHub says the head moved, the dialog closes and merging starts over', async () => {
    const answers: PullRequestMergeResult[] = [{ kind: 'head-moved' }, { kind: 'merged' }];
    const dialog = await mountDialog(() => answers.shift());
    await dialog.act(({ setIsOpen }) => setIsOpen(true));
    await dialog.act(({ confirm }) => confirm());
    expect(dialog.current().isOpen).toBe(false);
    expect(dialog.toasts()).toEqual(branchChanged);
    await dialog.show(pageAt('reviewed'));
    await dialog.act(({ confirm }) => confirm());
    expect(dialog.merged()).toEqual(['seen']);
    await dialog.act(({ setIsOpen }) => setIsOpen(true));
    await dialog.act(({ confirm }) => confirm());
    expect(dialog.merged()).toEqual(['seen', 'reviewed']);
    await dialog.unmount();
});

test('a push during a merge GitHub then refuses still says why nothing merged', async () => {
    const github = Promise.withResolvers<PullRequestMergeResult>();
    const dialog = await mountDialog(() => github.promise);
    await dialog.act(({ setIsOpen }) => setIsOpen(true));
    await dialog.act(({ confirm }) => confirm());
    await dialog.show(pageAt('unseen'));
    expect(dialog.current()).toMatchObject({ isOpen: false, isPending: true });
    expect(dialog.toasts()).toEqual([]);
    await dialog.act(() => github.resolve({ kind: 'refused', reason: 'A rule blocks it.' }));
    expect(dialog.current()).toMatchObject({ isOpen: false, isPending: false });
    expect(dialog.toasts()).toEqual(branchChanged);
    await dialog.unmount();
});

test('a refusal stays in the dialog with its reason', async () => {
    const dialog = await mountDialog(() => ({ kind: 'refused', reason: 'A rule blocks it.' }));
    await dialog.act(({ setIsOpen }) => setIsOpen(true));
    await dialog.act(({ confirm }) => confirm());
    expect(dialog.current()).toMatchObject({ failure: 'A rule blocks it.', isOpen: true });
    await dialog.unmount();
});

async function mountDialog(
    answer: (
        call: RecordedCall
    ) => Promise<PullRequestMergeResult> | PullRequestMergeResult | undefined
) {
    const earlier = new Set(toastQueue.visibleToasts.map(({ key }) => key));
    let show: (page: PullRequestPage) => void = () => undefined;
    const { harness, hook, mounted } = await mountCallHook(() => {
        const [page, setPage] = React.useState<PullRequestPage>(() => pageAt('seen'));
        show = setPage;
        return useMergeDialog(page, 'srv_1');
    }, answer);
    return {
        act: (run: (dialog: ReturnType<typeof useMergeDialog>) => void) =>
            harness.act(async () => {
                run(hook());
                await Bun.sleep(0);
            }),
        current: hook,
        merged: () => harness.calls.map(({ input }) => (input as { headSha: string }).headSha),
        show: (page: PullRequestPage) => harness.act(async () => show(page)),
        toasts: () =>
            toastQueue.visibleToasts
                .filter(({ key }) => !earlier.has(key))
                .map(({ content }) => content.title),
        unmount: mounted.unmount,
    };
}

function pageAt(headSha: string) {
    const page = testPullRequestPage();
    return { ...page, reading: { ...page.reading, headSha } } satisfies PullRequestPage;
}
