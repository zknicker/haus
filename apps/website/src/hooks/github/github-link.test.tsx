import { expect, test } from 'bun:test';
import type { GithubInstallation, GithubInstallCandidate } from '@haus/api';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { installRealtimeTestDom } from '../../test-support/realtime-stream-harness.tsx';
import { mountCallHook } from '../../test-support/trpc-call-harness.tsx';
import { useGithubBindInstallation } from './use-github-bind-installation.ts';
import { useGithubUnbindInstallation } from './use-github-unbind-installation.ts';

installRealtimeTestDom();

const connection = { connectionId: 'mcp_github', serverId: 'srv_1' };
const installationsKey = getQueryKey(hausTrpc.github.installations, connection, 'query');
const candidatesKey = getQueryKey(hausTrpc.github.installCandidates, connection, 'query');
const candidate = {
    account: { id: 5, login: 'punchpress', type: 'Organization' },
    githubInstallationId: 52,
    repositorySelection: 'all',
} satisfies GithubInstallCandidate;
const installation = {
    ...candidate,
    accessibleRepositoryCount: 4,
    accessSyncedAt: null,
    connectionId: connection.connectionId,
    createdAt: '2026-11-30T00:00:00.000Z',
    id: 'ghi_punchpress',
    permissions: { contents: 'write' },
    removedAt: null,
    status: 'active',
    updatedAt: '2026-11-30T00:00:00.000Z',
} satisfies GithubInstallation;

test('Link shows the organization linked at once, then as the Server saved it', async () => {
    const page = await mountPage({ candidates: [candidate], installations: [] });
    await page.act(() => void page.hook().bind(candidate));

    expect(page.linked()).toEqual([{ connectionId: null, login: 'punchpress' }]);
    expect(page.offered()).toEqual([]);

    await page.answer({ installation });
    expect(page.linked()).toEqual([{ connectionId: connection.connectionId, login: 'punchpress' }]);
    expect(page.offered()).toEqual([]);
    await page.unmount();
});

test('a refused Link offers the organization again', async () => {
    const page = await mountPage({ candidates: [candidate], installations: [] });
    await page.act(() => void page.hook().bind(candidate));
    await page.refuse('Only an admin can link it.');

    expect(page.linked()).toEqual([]);
    expect(page.offered()).toEqual(['punchpress']);
    await page.unmount();
});

test('Unlink offers the organization for linking at once, and a refusal keeps it linked', async () => {
    const page = await mountPage({ candidates: [], installations: [installation] });
    await page.act(() => void page.hook().unbind(installation));

    expect(page.linked()).toEqual([]);
    expect(page.offered()).toEqual(['punchpress']);

    await page.refuse('GitHub didn’t answer.');
    expect(page.linked()).toEqual([{ connectionId: connection.connectionId, login: 'punchpress' }]);
    expect(page.offered()).toEqual([]);
    await page.unmount();
});

async function mountPage(seed: {
    candidates: GithubInstallCandidate[];
    installations: GithubInstallation[];
}) {
    const settle = Promise.withResolvers<unknown>();
    const { harness, hook, mounted } = await mountCallHook(
        () => ({
            ...useGithubBindInstallation(connection.serverId, connection.connectionId),
            ...useGithubUnbindInstallation(connection.serverId, connection.connectionId),
        }),
        () => settle.promise,
        (queryClient) => {
            queryClient.setQueryData(installationsKey, seed.installations);
            queryClient.setQueryData(candidatesKey, seed.candidates);
        }
    );
    const act = (run: () => void) =>
        harness.act(async () => {
            run();
            await Promise.resolve();
        });
    const settled = (how: () => void) =>
        harness.act(async () => {
            how();
            await settle.promise.catch(() => undefined);
        });
    return {
        act,
        answer: (answer: unknown) => settled(() => settle.resolve(answer)),
        hook,
        linked: () =>
            harness.queryClient
                .getQueryData<GithubInstallation[]>(installationsKey)
                ?.map((entry) => ({
                    connectionId: entry.connectionId,
                    login: entry.account.login,
                })),
        offered: () =>
            harness.queryClient
                .getQueryData<GithubInstallCandidate[]>(candidatesKey)
                ?.map((entry) => entry.account.login),
        refuse: (message: string) => settled(() => settle.reject(new Error(message))),
        unmount: mounted.unmount,
    };
}
