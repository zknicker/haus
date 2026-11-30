import { expect, test } from 'bun:test';
import type { GithubInstallation, RepoList, RepoListEntry } from '@haus/api';
import { githubOrgIssueText, githubOrgSections, githubReposState } from './github-org-sections.ts';

const permissions = {
    actions: 'write',
    checks: 'read',
    contents: 'write',
    deployments: 'read',
    issues: 'write',
    pull_requests: 'write',
} as const;

function installation(login: string, overrides: Partial<GithubInstallation> = {}) {
    return {
        accessibleRepositoryCount: 3,
        accessSyncedAt: null,
        account: { id: login.length, login, type: 'Organization' },
        connectionId: 'mcp_github',
        createdAt: '2026-11-30T00:00:00.000Z',
        githubInstallationId: login.length + 100,
        id: `ghi_${login}`,
        permissions,
        removedAt: null,
        repositorySelection: 'selected',
        status: 'active',
        updatedAt: '2026-11-30T00:00:00.000Z',
        ...overrides,
    } satisfies GithubInstallation;
}

function repo(repository: string, githubAccess: RepoListEntry['githubAccess']) {
    return { devices: [], githubAccess, repository } satisfies RepoListEntry;
}

const ready = { status: 'ready' } as const;
const needsAccess = { installation: null, status: 'app-needs-access' } as const;

test('repos group under the account that installed the App, named without the owner', () => {
    const sections = githubOrgSections({
        installations: [installation('zknicker'), installation('merchbaseco')],
        repos: [
            repo('merchbaseco/site', ready),
            repo('zknicker/dotfiles', ready),
            repo('merchbaseco/atlas', ready),
        ],
    });

    expect(sections.map((section) => section.owner)).toEqual(['merchbaseco', 'zknicker']);
    expect(sections[0]?.repos.map((entry) => entry.name)).toEqual(['atlas', 'site']);
    expect(sections[0]?.repos[0]?.repository).toBe('merchbaseco/atlas');
});

test('an account with the App but no added repos still has a section', () => {
    const [section] = githubOrgSections({ installations: [installation('acme')], repos: [] });
    expect(section).toMatchObject({ kind: 'installed', owner: 'acme', repos: [] });
});

test('repos whose owner has no live installation land in a last section per owner', () => {
    const sections = githubOrgSections({
        installations: [installation('acme'), installation('scenic', { status: 'removed' })],
        repos: [repo('scenic/app', needsAccess), repo('acme/web', ready), repo('Acme/api', ready)],
    });

    expect(sections.map((section) => [section.kind, section.owner])).toEqual([
        ['installed', 'acme'],
        ['not-installed', 'scenic'],
    ]);
    expect(sections[0]?.repos.map((entry) => entry.name)).toEqual(['api', 'web']);
    expect(sections[1]?.repos[0]?.noAccess).toBe(false);
});

test('only a repo the installed App can’t reach is flagged; a suspended account states it once', () => {
    const [active, suspended] = githubOrgSections({
        installations: [installation('acme'), installation('zed', { status: 'suspended' })],
        repos: [
            repo('acme/web', ready),
            repo('acme/secret', needsAccess),
            repo('zed/tool', needsAccess),
        ],
    });

    expect(active?.repos.map((entry) => entry.noAccess)).toEqual([true, false]);
    expect(suspended).toMatchObject({ issue: 'suspended' });
    expect(suspended?.repos.map((entry) => entry.noAccess)).toEqual([false]);
});

test('a section header states an account problem in one sentence', () => {
    const [missing] = githubOrgSections({
        installations: [],
        repos: [repo('scenic/app', needsAccess)],
    });
    const [permissionsNeeded] = githubOrgSections({
        installations: [installation('acme', { permissions: { contents: 'write' } })],
        repos: [],
    });
    if (!(missing && permissionsNeeded)) {
        throw new Error('expected sections');
    }

    expect(githubOrgIssueText(missing, true)).toBe(
        'The Haus GitHub App isn’t installed on this account.'
    );
    expect(githubOrgIssueText(missing, false)).toBeNull();
    expect(githubOrgIssueText(permissionsNeeded, true)).toBe(
        'Accept the Haus GitHub App’s new permissions on GitHub.'
    );
});

test('the page waits for the list and installations, and flags a GitHub outage once', () => {
    const list: RepoList = {
        canManage: true,
        github: { connectionId: 'mcp_github', hasLiveInstallation: true, status: 'connected' },
        repos: [repo('acme/web', { status: 'github-unavailable' })],
    };

    expect(githubReposState({ error: null, installations: undefined, list })).toEqual({
        kind: 'loading',
    });
    expect(
        githubReposState({ error: { message: 'Offline' }, installations: undefined, list })
    ).toEqual({ kind: 'error', message: 'Offline' });
    expect(
        githubReposState({ error: null, installations: [installation('acme')], list })
    ).toMatchObject({ canManage: true, connected: true, kind: 'ready', unavailable: true });
});
