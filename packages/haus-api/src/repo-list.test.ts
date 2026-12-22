import { expect, test } from 'bun:test';
import {
    repoAccessSchema,
    repoAddInputSchema,
    repoBranchesSchema,
    repoGithubAccessSchema,
    repoListSchema,
    repoReachableInputSchema,
    repoReachableSchema,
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

test('a listed repo carries the Devices that hold it and nothing GitHub or a Device must answer', () => {
    const list = repoListSchema.parse({
        canManage: true,
        repos: [
            {
                devices: [
                    {
                        computerId: 'cmp_studio',
                        computerName: 'Studio',
                        kind: 'linked',
                        path: '/Users/ada/src/widgets',
                    },
                    {
                        computerId: 'cmp_mini',
                        computerName: null,
                        kind: 'haus-clone',
                        path: '/srv/repos/acme/widgets',
                    },
                ],
                repository: 'Acme/Widgets',
            },
            { devices: [], repository: 'acme/gears' },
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
    expect(
        repoListSchema.safeParse({
            ...list,
            repos: [{ ...list.repos[0], devices: [{ ...device, state: 'present' }] }],
        }).success
    ).toBe(false);
    expect(
        repoAccessSchema.parse({
            repos: [{ githubAccess: { status: 'ready' }, repository: 'Acme/Widgets' }],
        }).repos
    ).toEqual([{ githubAccess: { status: 'ready' }, repository: 'acme/widgets' }]);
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
    const ready = { repositories: ['acme/widgets'], status: 'ready' as const };
    expect(repoReachableInputSchema.parse({ owner: 'Acme', serverId: 'srv_1' }).owner).toBe('acme');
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
