import { expect, test } from 'bun:test';
import type {
    GithubInstallation,
    GithubInstallCandidate,
    McpConnection,
    RepoAccess,
    RepoList,
} from '@haus/api';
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
const punchpress = {
    account: { id: 8, login: 'punchpress', type: 'Organization' },
    githubInstallationId: 60,
    repositorySelection: 'all',
} satisfies GithubInstallCandidate;
const list = {
    canManage: true,
    repos: [
        {
            devices: [
                {
                    computerId: 'cmp_1',
                    computerName: 'MacBook Pro',
                    kind: 'linked',
                    path: '/Users/ada/code/widgets',
                },
            ],
            repository: 'acme/widgets',
        },
        { devices: [], repository: 'acme/site' },
        { devices: [], repository: 'scenic/app' },
    ],
} satisfies RepoList;
const access = {
    repos: [
        {
            githubAccess: { installation: null, status: 'app-needs-access' },
            repository: 'acme/widgets',
        },
        { githubAccess: { status: 'ready' }, repository: 'acme/site' },
        {
            githubAccess: { installation: null, status: 'app-needs-access' },
            repository: 'scenic/app',
        },
    ],
} satisfies RepoAccess;

test('the page lists every repo from what the Server knows, before GitHub answers', () => {
    const waiting = render({});
    const answered = render({ access });

    for (const name of ['widgets', 'site', 'app']) {
        expect(waiting).toContain(`>${name}<`);
        expect(answered).toContain(`>${name}<`);
    }
    expect(waiting).not.toContain('No access');
    expect(answered.match(/No access/gu)).toHaveLength(1);
    expect(answered).not.toContain('MacBook Pro');
});

test('every add is a + icon that names what it adds, and the organization one sits by the page title', () => {
    const html = render({});

    expect(html).not.toContain('>Add organization<');
    expect(html).not.toContain('>Add repository<');
    expect(html.match(/aria-label="Add organization"/gu)).toHaveLength(1);
    expect(html.indexOf('aria-label="Add organization"')).toBeLessThan(html.indexOf('>Account<'));
    expect(html).toContain('aria-label="Add repository to acme"');
    expect(html).toContain('aria-label="Remove acme/site from Haus"');
});

test('an organization that is installed but not linked shows its Link icon on the page', () => {
    const html = render({ candidates: [punchpress] });

    expect(html).toContain('aria-label="Link punchpress"');
    expect(html).not.toContain('>Link punchpress<');
    expect(html).toContain('>All repositories<');
    expect(html).not.toContain('aria-label="Add repository to punchpress"');
    expect(html.indexOf('aria-label="Link punchpress"')).toBeGreaterThan(html.indexOf('>acme<'));
});

test('the signed-in account shows once, holding its own repos', () => {
    const html = render({
        installations: [
            {
                ...acme,
                account: { id: 1, login: 'zknicker', type: 'User' },
                githubInstallationId: 1,
                id: 'ghi_zknicker',
            },
        ],
        list: { ...list, repos: [{ devices: [], repository: 'zknicker/haus' }] },
    });

    expect(html.match(/>zknicker</gu)).toHaveLength(1);
    expect(html).toContain('>haus<');
    expect(html).toContain('aria-label="Add repository to zknicker"');
});

test('a repo whose account has no installation lands in its own section that states it once', () => {
    const html = render({ access });

    expect(html).toContain('>scenic<');
    expect(html.match(/isn’t installed on this account/gu)).toHaveLength(1);
    expect(html).toContain('>Install<');
    expect(html.indexOf('>scenic<')).toBeGreaterThan(html.indexOf('>acme<'));
});

test('an account with no repos added shows an empty row inside its card', () => {
    const html = render({ list: { ...list, repos: [] } });

    expect(html).toContain('No repositories added yet.');
    expect(html).toContain('class="item-card');
});

test('members read the repos; only Owners and Admins add, link and remove', () => {
    const member = render({
        candidates: [punchpress],
        canManage: false,
        list: { ...list, canManage: false },
    });

    expect(member).toContain('>site<');
    for (const action of ['Add repository', 'Add organization', 'Link ', 'Remove ', 'actions']) {
        expect(member).not.toContain(action);
    }
});

test('a GitHub outage is one compact line with Recheck, below the repos it can’t move', () => {
    const html = render({
        access: {
            repos: [
                { githubAccess: { status: 'github-unavailable' }, repository: 'acme/site' },
                { githubAccess: { status: 'github-unavailable' }, repository: 'acme/widgets' },
            ],
        },
    });

    expect(html.match(/class="alert /gu)).toHaveLength(1);
    expect(html).toContain('>Recheck<');
    expect(html.indexOf('GitHub didn’t answer.')).toBeGreaterThan(html.indexOf('>site<'));
});

function render(input: {
    access?: RepoAccess;
    candidates?: GithubInstallCandidate[];
    canManage?: boolean;
    installations?: GithubInstallation[];
    list?: RepoList;
}) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
    });
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    const utils = createTRPCQueryUtils({ client, queryClient });
    const scope = { connectionId: connection.id, serverId };
    utils.mcp.list.setData({ serverId }, [connection]);
    utils.github.installations.setData(scope, input.installations ?? [acme]);
    utils.github.installCandidates.setData(scope, input.candidates ?? []);
    utils.repo.list.setData({ serverId }, input.list ?? list);
    if (input.access) {
        utils.repo.access.setData({ serverId }, input.access);
    }
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter>
                    <GithubSettings canManage={input.canManage ?? true} serverId={serverId} />
                </MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}
