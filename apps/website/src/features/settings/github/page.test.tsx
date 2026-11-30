import { expect, test } from 'bun:test';
import type { GithubInstallation, McpConnection, RepoList } from '@haus/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { GithubSettings } from './page.tsx';

const serverId = 'srv_github';
const connection = {
    accountLabel: 'zknicker',
    auth: 'oauth',
    connected: true,
    grants: [],
    headerNames: [],
    icon: null,
    id: 'mcp_github',
    name: 'GitHub',
    preset: 'github',
    serverId,
    status: 'online',
    summary: null,
    tools: [],
    url: 'https://api.githubcopilot.com/mcp/',
} satisfies McpConnection;
const acme = {
    accessibleRepositoryCount: 4,
    accessSyncedAt: null,
    account: { id: 7, login: 'acme', type: 'Organization' },
    connectionId: connection.id,
    createdAt: '2026-11-30T00:00:00.000Z',
    githubInstallationId: 52,
    id: 'ghi_acme',
    permissions: {
        actions: 'write',
        checks: 'read',
        contents: 'write',
        deployments: 'read',
        issues: 'write',
        pull_requests: 'write',
    },
    removedAt: null,
    repositorySelection: 'selected',
    status: 'active',
    updatedAt: '2026-11-30T00:00:00.000Z',
} satisfies GithubInstallation;
const list = {
    canManage: true,
    github: { connectionId: connection.id, hasLiveInstallation: true, status: 'connected' },
    repos: [
        {
            devices: [
                {
                    computerId: 'cmp_1',
                    computerName: 'MacBook Pro',
                    kind: 'linked',
                    path: '/Users/ada/code/widgets',
                    state: 'missing',
                },
            ],
            githubAccess: { installation: null, status: 'app-needs-access' },
            repository: 'acme/widgets',
        },
        { devices: [], githubAccess: { status: 'ready' }, repository: 'acme/site' },
        {
            devices: [],
            githubAccess: { installation: null, status: 'app-needs-access' },
            repository: 'scenic/app',
        },
    ],
} satisfies RepoList;

test('repos sit under their account by name alone, with one chip for the one that needs access', () => {
    const html = render({ canManage: true, installations: [acme], list });

    expect(html).toContain('>acme<');
    expect(html).toContain('>widgets<');
    expect(html).toContain('>site<');
    expect(html).not.toContain('>acme/site<');
    expect(html.match(/chip--warning/gu)).toHaveLength(1);
    expect(html).toContain('No access');
    expect(html).not.toContain('MacBook Pro');
    expect(html).not.toContain('Cloned when needed');
    expect(html).not.toContain('nstallation');
    expect(html).toContain('aria-label="acme actions"');
    expect(html.indexOf('aria-label="acme actions"')).toBeLessThan(
        html.indexOf('aria-label="Add repository to acme"')
    );
});

test('a repo whose account has no installation lands in its own section that states it once', () => {
    const html = render({ canManage: true, installations: [acme], list });

    expect(html).toContain('>scenic<');
    expect(html.match(/isn’t installed on this account/gu)).toHaveLength(1);
    expect(html).toContain('>Install<');
    expect(html.indexOf('>scenic<')).toBeGreaterThan(html.indexOf('>acme<'));
});

test('an account with no repos added shows an empty row inside its card', () => {
    const html = render({ canManage: true, installations: [acme], list: { ...list, repos: [] } });

    expect(html).toContain('No repositories added yet.');
    expect(html).toContain('class="item-card');
});

test('members read the repos; Owners and Admins add, link and remove', () => {
    const member = render({
        canManage: false,
        installations: [acme],
        list: { ...list, canManage: false },
    });
    expect(member).toContain('>site<');
    expect(member).not.toContain('Add repository');
    expect(member).not.toContain('Add organization');
    expect(member).not.toContain('acme/site actions');
    expect(member).not.toContain('acme actions');

    const admin = render({ canManage: true, installations: [acme], list });
    expect(admin).toContain('aria-label="Add organization"');
    expect(admin).toContain('aria-label="acme/site actions"');
});

test('a GitHub outage is one compact line with Recheck', () => {
    const html = render({
        canManage: true,
        installations: [acme],
        list: {
            ...list,
            repos: [
                {
                    devices: [],
                    githubAccess: { status: 'github-unavailable' },
                    repository: 'acme/site',
                },
            ],
        },
    });

    expect(html.match(/class="alert /gu)).toHaveLength(1);
    expect(html).toContain('GitHub didn’t answer.');
    expect(html).not.toContain('alert__description');
    expect(html).toContain('>Recheck<');
});

function render(input: {
    canManage: boolean;
    installations: readonly GithubInstallation[];
    list: RepoList;
}) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
    });
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    const utils = createTRPCQueryUtils({ client, queryClient });
    utils.mcp.list.setData({ serverId }, [connection]);
    utils.github.installations.setData({ connectionId: connection.id, serverId }, [
        ...input.installations,
    ]);
    utils.repo.list.setData({ serverId }, input.list);
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter>
                    <GithubSettings canManage={input.canManage} serverId={serverId} />
                </MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}
