import { expect, test } from 'bun:test';
import type { RepoList, RepoListEntry } from '@haus/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { ReposSettings } from './page.tsx';

const serverId = 'srv_repos';
const connected = {
    connectionId: 'mcp_github',
    hasLiveInstallation: true,
    status: 'connected',
} as const;
const widgets: RepoListEntry = {
    devices: [
        {
            computerId: 'cmp_1',
            computerName: 'MacBook Pro',
            kind: 'linked',
            path: '/a',
            state: 'present',
        },
        {
            computerId: 'cmp_2',
            computerName: 'Mac mini',
            kind: 'haus-clone',
            path: '/b',
            state: null,
        },
    ],
    githubAccess: {
        installation: {
            account: { id: 77, login: 'acme', type: 'Organization' },
            githubInstallationId: 5201,
        },
        status: 'app-needs-access',
    },
    repository: 'acme/widgets',
};
const site: RepoListEntry = {
    devices: [],
    githubAccess: { status: 'ready' },
    repository: 'acme/site',
};

test('rows say where each repo lives; only a repo with its own problem carries a chip', () => {
    const html = render({ canManage: true, github: connected, repos: [widgets, site] });

    expect(html).toContain('acme/widgets');
    expect(html).toContain('On MacBook Pro, Mac mini');
    expect(html).toContain('On no device yet · cloned when needed');
    expect(html.match(/chip--warning/gu)).toHaveLength(1);
    expect(html).toContain('No App access');
    expect(html).toContain('aria-label="acme/site actions"');
    expect(html).not.toContain('Fix');
    expect(html).not.toContain('Connect GitHub');
    expect(html).not.toContain('Manage the GitHub installation');
});

test('one banner names the Server-wide problem with its fix', () => {
    const unreachable = render({ canManage: true, github: connected, repos: [widgets, site] });
    expect(unreachable).toContain('The Haus GitHub App can’t reach 1 repository');
    expect(unreachable).toContain('Grant it access to acme/widgets on GitHub');
    expect(unreachable).toContain('Manage access');

    const unconnected = render({
        canManage: true,
        github: { status: 'not-connected' },
        repos: [{ ...site, githubAccess: { status: 'github-not-connected' } }],
    });
    expect(unconnected).toContain('GitHub is not connected');
    expect(unconnected).toContain('Set up GitHub');
    expect(unconnected.match(/class="alert alert--/gu)).toHaveLength(1);

    const unavailable = render({
        canManage: false,
        github: connected,
        repos: [{ ...site, githubAccess: { status: 'github-unavailable' } }],
    });
    expect(unavailable).toContain('GitHub did not answer');
    expect(unavailable.match(/>Recheck</gu)).toHaveLength(1);
});

test('members read the list; Owners and Admins add and remove', () => {
    const member = render({ canManage: false, github: connected, repos: [site] });
    expect(member).not.toContain('Add repository');
    expect(member).not.toContain('acme/site actions');

    const admin = render({ canManage: true, github: connected, repos: [site] });
    expect(admin).toContain('Add repository');
});

test('an empty list is an empty state; nothing but the header shows while it loads', () => {
    const empty = render({ canManage: true, github: connected, repos: [] });
    expect(empty).toContain('No repositories yet');
    expect(empty).toContain('Add repository');

    const loading = render(null);
    expect(loading).toContain('Repositories');
    expect(loading).not.toContain('No repositories yet');
    expect(loading).not.toContain('Add repository');
});

function render(list: RepoList | null) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
    });
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    if (list) {
        createTRPCQueryUtils({ client, queryClient }).repo.list.setData({ serverId }, list);
    }
    return renderToStaticMarkup(
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                <MemoryRouter>
                    <ReposSettings serverId={serverId} serverSlug="haus" />
                </MemoryRouter>
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}
