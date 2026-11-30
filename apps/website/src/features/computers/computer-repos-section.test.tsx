import { expect, test } from 'bun:test';
import type { ComputerRepos, RepoFolderState } from '@haus/api';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createTRPCQueryUtils } from '@trpc/react-query';
import { observable } from '@trpc/server/observable';
import type React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { RepoFolderDisclosure } from '../settings/repos/repo-folder-disclosure.tsx';
import { ComputerReposSection } from './computer-repos-section.tsx';

const serverId = 'srv_devices';
const computerId = 'cmp_devicestudio0000';
const target = { computerId, serverId };
const checkout = '/Users/ada/code/haus';
const clone = '/Users/ada/.haus/computer/servers/srv_devices/repos/haus/tools';
const defaultFolder = '/Users/ada/.haus/computer/servers/srv_devices/repos';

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
const attacher: ComputerRepos = {
    canEdit: true,
    canRemove: true,
    folders,
    reposFolder: { kind: 'default', path: defaultFolder },
};

test('Repositories lists the Repos folder, then each repo with its path from ~', () => {
    const html = render({ repos: attacher });

    expect(html).toContain('Repositories');
    expect(html).toContain('Repos folder');
    expect(html).toContain('Default · ~/.haus/computer/servers/srv_devices/repos');
    expect(html).toContain('>~/code/haus<');
    expect(html).toContain('>~/.haus/computer/servers/srv_devices/repos/haus/tools<');
    expect(html).not.toContain('Linked ·');
    expect(html).not.toContain('Haus clone ·');
    expect(html).toContain('aria-label="haus/haus actions"');
    expect(html).toContain('aria-label="haus/tools actions"');
    expect(html.match(/<hr/gu)).toHaveLength(2);
    expect(html).not.toContain('Folders');
});

test('only a missing folder carries a chip', () => {
    const html = render({
        repos: attacher,
        states: [
            { path: checkout, state: 'present' },
            { path: clone, state: 'missing' },
        ],
    });
    expect(html.match(/chip--warning/gu)).toHaveLength(1);
    expect(html).toContain('Missing');
    expect(
        render({ repos: attacher, states: [{ path: checkout, state: 'other-origin' }] })
    ).not.toContain('chip--warning');
});

test('the attacher links checkouts; every row with an action ends in one ••• menu', () => {
    const own = render({ repos: attacher });
    expect(own).toContain('Link checkouts');
    expect(own).toContain('aria-label="Repos folder actions"');
    expect(own.match(/<button/gu)).toHaveLength(4);

    const chosen = render({
        repos: { ...attacher, reposFolder: { kind: 'chosen', path: '/Volumes/code' } },
    });
    expect(chosen).toContain('/Volumes/code');

    const viewer = render({ repos: { ...attacher, canEdit: false, canRemove: false } });
    expect(viewer).not.toContain('Link checkouts');
    expect(viewer).toContain('aria-label="Repos folder actions"');
    expect(viewer).toContain('haus/haus actions');

    const unreported = render({
        repos: { ...attacher, canEdit: false, reposFolder: { kind: 'default', path: null } },
    });
    expect(unreported).not.toContain('Repos folder actions');
});

test('an offline Device keeps its folders without stale states and cannot scan', () => {
    const html = render({
        health: 'offline',
        repos: attacher,
        states: [{ path: clone, state: 'missing' }],
    });

    expect(html).toContain('haus/haus');
    expect(html).not.toContain('Missing');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Link checkouts/u);
});

test('nothing but the header shows while the Device’s repos load', () => {
    const html = render({});
    expect(html).toContain('Repositories');
    expect(html).not.toContain('Repos folder');
});

test('the link flow says what a folder grants', () => {
    const html = renderToStaticMarkup(<RepoFolderDisclosure />);

    expect(html).toContain(
        'Captains and Tasks work in git worktrees of this folder and share its <code>.git</code>. A Task can change its branches, including <code>main</code>, and its hooks and config.'
    );
});

function render(input: {
    health?: string;
    repos?: ComputerRepos;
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
    if (input.repos) {
        utils.computer.repos.setData(target, input.repos);
    }
    if (input.states) {
        utils.computer.repoFolderStates.setData(target, { states: input.states });
    }
    return renderToStaticMarkup(
        <Providers client={client} queryClient={queryClient}>
            <ComputerReposSection computerId={computerId} serverId={serverId} />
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
