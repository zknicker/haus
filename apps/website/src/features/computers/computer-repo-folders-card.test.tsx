import { expect, test } from 'bun:test';
import type { ComputerRepos, RepoFolderState, RepoList } from '@haus/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import type React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { RepoFolderDisclosure } from '../settings/repos/repo-folder-disclosure.tsx';
import { ComputerRepoFoldersCard } from './computer-repo-folders-card.tsx';

const serverId = 'srv_devices';
const computerId = 'cmp_devicestudio0000';
const target = { computerId, serverId };
const checkout = '/Users/ada/code/haus';
const clone = '/Users/ada/.haus/computer/servers/srv_devices/repos/haus/tools';

const folders: ComputerRepos['folders'] = [
    {
        addedAt: '2026-11-20T12:00:00.000Z',
        addedBy: { name: 'Ada', userId: 'usr_ada' },
        computerId,
        kind: 'linked',
        path: checkout,
        repository: 'haus/haus',
    },
    {
        addedAt: '2026-11-21T12:00:00.000Z',
        computerId,
        kind: 'haus-clone',
        path: clone,
        repository: 'haus/tools',
    },
];
const reposFolder = { kind: 'default', path: null } as const;

const repos: RepoList = {
    canManage: true,
    github: { connectionId: 'mcp_github', hasLiveInstallation: true, status: 'connected' },
    repos: [
        { devices: [], githubAccess: { status: 'ready' }, repository: 'haus/haus' },
        {
            devices: [],
            githubAccess: { installation: null, status: 'app-needs-access' },
            repository: 'haus/tools',
        },
    ],
};

test('a healthy folder is quiet and a folder with a GitHub gap shows that one issue', () => {
    const html = render({
        folders: { canEdit: true, canRemove: true, folders, reposFolder },
        repos,
        states: [
            { path: checkout, state: 'present' },
            { path: clone, state: 'present' },
        ],
    });
    expect(html).not.toContain('Ready');
    expect(html.match(/App access needed/gu)).toHaveLength(1);
    expect(html.match(/chip--warning/gu)).toHaveLength(1);
});

test('Folders lists each path with its repo, its top issue, and a row menu', () => {
    const html = render({
        folders: { canEdit: true, canRemove: true, folders, reposFolder },
        repos,
        states: [
            { path: checkout, state: 'present' },
            { path: clone, state: 'missing' },
        ],
    });

    expect(html).toContain('Folders');
    expect(html).toContain(checkout);
    expect(html).toContain('haus/haus');
    expect(html).toContain(clone);
    expect(html).toContain('haus/tools, Haus’s own clone');
    expect(html).not.toContain('Ready');
    expect(html).not.toContain('App access needed');
    expect(html.match(/Missing/gu)).toHaveLength(1);
    expect(html.match(/<hr/gu)).toHaveLength(1);
    expect(html).toContain('aria-label="haus/haus actions"');
    expect(html).toContain('aria-label="haus/tools actions"');
});

test('someone who cannot edit still sees every folder with its menu', () => {
    const html = render({ folders: { canEdit: false, canRemove: false, folders, reposFolder } });

    expect(html).toContain('haus/haus');
    expect(html).toContain('haus/haus actions');
});

test('the empty row shows only once the folders loaded with none', () => {
    expect(
        render({ folders: { canEdit: true, canRemove: true, folders: [], reposFolder } })
    ).toContain('No folders yet');
    const loading = render({});
    expect(loading).toContain('Folders');
    expect(loading).not.toContain('No folders yet');
});

test('an offline Device keeps its folders listed without stale states', () => {
    const html = render({
        folders: { canEdit: true, canRemove: true, folders, reposFolder },
        health: 'offline',
        states: [{ path: clone, state: 'missing' }],
    });

    expect(html).toContain('haus/haus');
    expect(html).not.toContain('Missing');
});

test('the add flow says what the folder grants', () => {
    const html = renderToStaticMarkup(<RepoFolderDisclosure />);

    expect(html).toContain(
        'Captains and Tasks work in git worktrees of this folder and share its <code>.git</code>. A Task can change its branches, including <code>main</code>, and its hooks and config.'
    );
});

function render(input: {
    folders?: ComputerRepos;
    health?: string;
    repos?: RepoList;
    states?: { path: string; state: RepoFolderState }[];
}) {
    const queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: Number.POSITIVE_INFINITY } },
    });
    const client = hausTrpc.createClient({
        links: [() => () => observable(() => () => undefined)],
    });
    const utils = createTRPCQueryUtils({ client, queryClient });
    utils.server.list.setData(undefined, [{ id: serverId, slug: 'devices' }] as never);
    utils.computer.list.setData({ serverId }, [
        {
            health: input.health ?? 'healthy',
            id: computerId,
            name: 'Studio Mac',
            operatingSystem: 'darwin',
            reportedInventory: { name: 'Studio Mac', runtimes: [] },
        },
    ] as never);
    if (input.folders) {
        utils.computer.repos.setData(target, input.folders);
    }
    if (input.states) {
        utils.computer.repoFolderStates.setData(target, { states: input.states });
    }
    if (input.repos) {
        utils.repo.list.setData({ serverId }, input.repos);
    }
    return renderToStaticMarkup(
        <Providers client={client} queryClient={queryClient}>
            <ComputerRepoFoldersCard computerId={computerId} serverId={serverId} />
        </Providers>
    );
}

function Providers({
    children,
    client,
    queryClient,
}: {
    children: React.ReactNode;
    client: ReturnType<typeof hausTrpc.createClient>;
    queryClient: QueryClient;
}) {
    return (
        <QueryClientProvider client={queryClient}>
            <hausTrpc.Provider client={client} queryClient={queryClient}>
                {children}
            </hausTrpc.Provider>
        </QueryClientProvider>
    );
}
