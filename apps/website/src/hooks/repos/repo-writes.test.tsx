import { expect, test } from 'bun:test';
import type { RepoList } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useRepoAdd } from './use-repo-add.ts';
import { useRepoRemove } from './use-repo-remove.ts';

installRealtimeTestDom();

const serverId = 'srv_1';
const listKey = getQueryKey(hausTrpc.repo.list, { serverId }, 'query');

test('three quick adds all show and all send before any answer', async () => {
    const page = await mountPage();
    await page.press((hook) => {
        void hook.add('acme/web');
        void hook.add('acme/api');
        void hook.add('acme/docs');
    });

    expect(page.listed()).toEqual(['acme/api', 'acme/docs', 'acme/site', 'acme/web']);
    expect(page.sent()).toEqual(['acme/web', 'acme/api', 'acme/docs']);

    await page.answer('acme/api');
    await page.answer('acme/web');
    expect(page.listed()).toEqual(['acme/api', 'acme/docs', 'acme/site', 'acme/web']);
    await page.unmount();
});

test('a refused add puts back only its own repository, and it can be added again', async () => {
    const page = await mountPage();
    await page.press((hook) => {
        void hook.add('acme/web');
        void hook.add('acme/api');
    });
    await page.refuse('acme/web');
    expect(page.listed()).toEqual(['acme/api', 'acme/site']);

    await page.press((hook) => void hook.add('acme/web'));
    expect(page.listed()).toEqual(['acme/api', 'acme/site', 'acme/web']);
    await page.unmount();
});

test('a removed repository goes at once and comes back when it is refused', async () => {
    const page = await mountPage();
    await page.press((hook) => void hook.remove('acme/site'));
    expect(page.listed()).toEqual([]);

    await page.refuse('acme/site');
    expect(page.listed()).toEqual(['acme/site']);
    await page.unmount();
});

function useRepoWrites() {
    return { ...useRepoAdd(serverId), ...useRepoRemove(serverId) };
}

async function mountPage() {
    const calls: {
        repository: string;
        settle: ReturnType<typeof Promise.withResolvers<unknown>>;
    }[] = [];
    const { harness, hook, mounted } = await mountCallHook(
        useRepoWrites,
        ({ input }) => {
            const settle = Promise.withResolvers<unknown>();
            calls.push({ repository: (input as { repository: string }).repository, settle });
            return settle.promise;
        },
        (queryClient) =>
            queryClient.setQueryData(listKey, {
                canManage: true,
                repos: [{ devices: [], repository: 'acme/site' }],
            } satisfies RepoList)
    );
    const settled = (repository: string, how: (call: (typeof calls)[number]) => void) =>
        harness.act(async () => {
            const call = calls.filter((entry) => entry.repository === repository).at(-1);
            if (!call) {
                throw new Error(`${repository} was never sent.`);
            }
            how(call);
            await call.settle.promise.catch(() => undefined);
        });

    return {
        answer: (repository: string) =>
            settled(repository, ({ settle }) => settle.resolve({ added: true, repository })),
        listed: () =>
            harness.queryClient
                .getQueryData<RepoList>(listKey)
                ?.repos.map((repo) => repo.repository),
        press: (run: (hook: ReturnType<typeof useRepoWrites>) => void) =>
            harness.act(async () => run(hook())),
        refuse: (repository: string) =>
            settled(repository, ({ settle }) => settle.reject(new Error('Refused.'))),
        sent: () => calls.map((call) => call.repository),
        unmount: mounted.unmount,
    };
}
