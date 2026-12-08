import { expect, test } from 'bun:test';
import {
    repoAddInputSchema,
    repoBranchesSchema,
    repoGithubAccessSchema,
    repoListSchema,
    repoReachableSchema,
    serverGithubSchema,
} from './repo-list.ts';

const installation = {
    account: { id: 77, login: 'Acme', type: 'Organization' },
    githubInstallationId: 5201,
} as const;

test('App access is one of four states, and only app-needs-access names an installation', () => {
    expect(repoGithubAccessSchema.parse({ status: 'ready' })).toEqual({ status: 'ready' });
    expect(
        repoGithubAccessSchema.parse({ installation: null, status: 'app-needs-access' })
    ).toEqual({ installation: null, status: 'app-needs-access' });
    expect(repoGithubAccessSchema.parse({ installation, status: 'app-needs-access' })).toEqual({
        installation,
        status: 'app-needs-access',
    });
    expect(repoGithubAccessSchema.safeParse({ installation, status: 'ready' }).success).toBe(false);
    expect(repoGithubAccessSchema.safeParse({ status: 'app-needs-access' }).success).toBe(false);
    expect(repoGithubAccessSchema.safeParse({ status: 'unknown' }).success).toBe(false);
});

test('Server GitHub names a connection only when connected', () => {
    expect(serverGithubSchema.parse({ status: 'not-connected' })).toEqual({
        status: 'not-connected',
    });
    const connected = {
        connectionId: 'mcp_github',
        hasLiveInstallation: false,
        status: 'connected',
    } as const;
    expect(serverGithubSchema.parse(connected)).toEqual(connected);
    expect(
        serverGithubSchema.safeParse({ connectionId: 'mcp_github', status: 'not-connected' })
            .success
    ).toBe(false);
    expect(serverGithubSchema.safeParse({ status: 'connected' }).success).toBe(false);
});

test('a listed repo carries the Devices that hold it, each with a folder kind and state', () => {
    const list = repoListSchema.parse({
        canManage: true,
        github: { status: 'not-connected' },
        repos: [
            {
                devices: [
                    {
                        computerId: 'cmp_studio',
                        computerName: 'Studio',
                        kind: 'linked',
                        path: '/Users/ada/src/widgets',
                        state: 'present',
                    },
                    {
                        computerId: 'cmp_mini',
                        computerName: null,
                        kind: 'haus-clone',
                        path: '/srv/repos/acme/widgets',
                        state: null,
                    },
                ],
                githubAccess: { status: 'github-not-connected' },
                repository: 'Acme/Widgets',
            },
            { devices: [], githubAccess: { status: 'ready' }, repository: 'acme/gears' },
        ],
    });

    expect(list.repos[0]?.repository).toBe('acme/widgets');
    const [device] = list.repos[0]?.devices ?? [];
    expect(
        repoListSchema.safeParse({
            ...list,
            repos: [{ ...list.repos[0], devices: [{ ...device, path: 'w' }] }],
        }).success
    ).toBe(false);
    expect(
        repoListSchema.safeParse({
            ...list,
            repos: [{ ...list.repos[0], devices: [{ ...device, kind: 'worker' }] }],
        }).success
    ).toBe(false);
});

test('a repo is added by name alone', () => {
    expect(repoAddInputSchema.parse({ repository: 'Acme/Widgets', serverId: 'srv_1' })).toEqual({
        repository: 'acme/widgets',
        serverId: 'srv_1',
    });
    expect(
        repoAddInputSchema.safeParse({
            computerId: 'cmp_1',
            repository: 'acme/widgets',
            serverId: 'srv_1',
        }).success
    ).toBe(false);
});

test('the picker lists reachable repos only when GitHub is ready', () => {
    const ready = {
        repos: [{ onServer: true, private: false, repository: 'acme/widgets' }],
        status: 'ready' as const,
        truncated: false,
    };
    expect(repoReachableSchema.parse(ready)).toEqual(ready);
    expect(repoReachableSchema.parse({ status: 'no-installation' })).toEqual({
        status: 'no-installation',
    });
    expect(repoReachableSchema.safeParse({ ...ready, status: 'github-unavailable' }).success).toBe(
        false
    );
});

test('branches are ready with a default branch, or unavailable with nothing else', () => {
    expect(
        repoBranchesSchema.safeParse({
            branches: ['feature/a'],
            defaultBranch: 'main',
            status: 'ready',
            truncated: false,
        }).success
    ).toBe(true);
    expect(
        repoBranchesSchema.safeParse({ defaultBranch: 'main', status: 'unavailable' }).success
    ).toBe(false);
});
