import { expect, test } from 'bun:test';
import type { GithubInstallation, GithubInstallCandidate, RepoAccess, RepoList } from '@haus/api';
import {
    type GithubReposInput,
    githubOrgIssueText,
    githubReposState,
} from './github-org-sections.ts';

const permissions = {
    actions: 'write',
    checks: 'read',
    contents: 'write',
    deployments: 'read',
    issues: 'write',
    pull_requests: 'write',
} as const;

function installation(
    login: string,
    githubInstallationId: number,
    overrides: Partial<GithubInstallation> = {}
) {
    return {
        accessibleRepositoryCount: 3,
        accessSyncedAt: null,
        account: { id: githubInstallationId, login, type: 'Organization' },
        connectionId: 'mcp_github',
        createdAt: '2026-11-30T00:00:00.000Z',
        githubInstallationId,
        id: `ghi_${login}`,
        permissions,
        removedAt: null,
        repositorySelection: 'selected',
        status: 'active',
        updatedAt: '2026-11-30T00:00:00.000Z',
        ...overrides,
    } satisfies GithubInstallation;
}

function candidate(login: string, githubInstallationId: number) {
    return {
        account: { id: githubInstallationId, login, type: 'Organization' },
        githubInstallationId,
        repositorySelection: 'all',
    } satisfies GithubInstallCandidate;
}

function list(...repositories: string[]) {
    return {
        canManage: true,
        repos: repositories.map((repository) => ({ devices: [], repository })),
    } satisfies RepoList;
}

function access(status: 'app-needs-access' | 'github-unavailable', ...repositories: string[]) {
    return {
        repos: repositories.map((repository) => ({
            githubAccess:
                status === 'app-needs-access' ? { installation: null, status } : { status },
            repository,
        })),
    } satisfies RepoAccess;
}

function ready(input: Partial<GithubReposInput>) {
    const state = githubReposState({
        access: undefined,
        accountLogin: null,
        candidates: [],
        error: null,
        installations: [],
        list: list(),
        ...input,
    });
    if (state.kind !== 'ready') {
        throw new Error(`expected ready, got ${state.kind}`);
    }
    return state;
}

const kinds = (state: ReturnType<typeof ready>) =>
    state.sections.map((section) => [section.owner, section.install.kind]);

test('repos group under the account that installed the App, named without the owner', () => {
    const { sections } = ready({
        installations: [installation('merchbaseco', 9), installation('zknicker', 4)],
        list: list('merchbaseco/site', 'zknicker/dotfiles', 'merchbaseco/atlas'),
    });

    expect(sections.map((section) => section.owner)).toEqual(['zknicker', 'merchbaseco']);
    expect(sections[1]?.repos.map((entry) => entry.name)).toEqual(['atlas', 'site']);
    expect(sections[1]?.repos[0]?.repository).toBe('merchbaseco/atlas');
});

test('the signed-in account is its own section, never also one of the owners below it', () => {
    const input = {
        accountLogin: 'ZKnicker',
        installations: [installation('zknicker', 4), installation('acme', 9)],
        list: list('zknicker/dotfiles', 'acme/web'),
    };
    const state = ready(input);

    expect(state.account).toMatchObject({ install: { kind: 'installed' }, owner: 'zknicker' });
    expect(state.account?.repos.map((entry) => entry.name)).toEqual(['dotfiles']);
    expect(kinds(state)).toEqual([['acme', 'installed']]);
    expect(ready({ ...input, installations: [], list: list() }).account).toBeNull();
});

test('an organization keeps its place while it is linked and after it is unlinked', () => {
    const before = installation('acme', 3);
    const after = installation('zed', 9);
    const waiting = ready({
        candidates: [candidate('punchpress', 5)],
        installations: [after, before],
    });
    const linking = ready({
        installations: [after, before, installation('punchpress', 5, { connectionId: null })],
    });
    const linked = ready({ installations: [after, before, installation('punchpress', 5)] });

    expect(kinds(waiting)[1]).toEqual(['punchpress', 'linkable']);
    expect(kinds(linking)[1]).toEqual(['punchpress', 'linking']);
    expect(kinds(linked)[1]).toEqual(['punchpress', 'installed']);
});

test('an account shows once while a linked and an unlinked read of it disagree', () => {
    const state = ready({
        candidates: [candidate('Acme', 7)],
        installations: [installation('acme', 3)],
        list: list('acme/web'),
    });
    expect(kinds(state)).toEqual([['acme', 'installed']]);
});

test('repos whose owner has no live installation land in a last section per owner', () => {
    const state = ready({
        installations: [
            installation('acme', 90),
            installation('scenic', 2, { connectionId: null, status: 'removed' }),
        ],
        list: list('scenic/app', 'acme/web', 'acme/api'),
    });

    expect(kinds(state)).toEqual([
        ['acme', 'installed'],
        ['scenic', 'not-installed'],
    ]);
    expect(state.sections[0]?.repos.map((entry) => entry.name)).toEqual(['api', 'web']);

    const offered = ready({
        candidates: [candidate('scenic', 2)],
        list: list('scenic/app'),
    });
    expect(kinds(offered)).toEqual([['scenic', 'linkable']]);
    expect(offered.sections[0]?.repos.map((entry) => entry.name)).toEqual(['app']);
});

test('what GitHub says flags only a repo the installed App can’t reach, and moves nothing', () => {
    const input = {
        installations: [
            installation('acme', 1),
            installation('zed', 2, { status: 'suspended' as const }),
        ],
        list: list('acme/secret', 'acme/web', 'zed/tool'),
    };
    const names = (state: ReturnType<typeof ready>) =>
        state.sections.map((section) => section.repos.map((entry) => entry.repository));
    const before = ready(input);
    const after = ready({
        ...input,
        access: access('app-needs-access', 'acme/secret', 'zed/tool'),
    });

    expect(names(after)).toEqual(names(before));
    expect(before.sections[0]?.repos.map((entry) => entry.noAccess)).toEqual([false, false]);
    expect(after.sections[0]?.repos.map((entry) => entry.noAccess)).toEqual([true, false]);
    expect(after.sections[1]?.repos.map((entry) => entry.noAccess)).toEqual([false]);
});

test('a section header states an account problem in one sentence', () => {
    const [permissionsNeeded] = ready({
        installations: [installation('acme', 1, { permissions: { contents: 'write' } })],
    }).sections;
    const [linking] = ready({
        installations: [installation('acme', 1, { connectionId: null, permissions: {} })],
    }).sections;
    if (!(linking && permissionsNeeded)) {
        throw new Error('expected sections');
    }

    expect(githubOrgIssueText({ kind: 'not-installed' }, true)).toBe(
        'The Haus GitHub App isn’t installed on this account.'
    );
    expect(githubOrgIssueText({ kind: 'not-installed' }, false)).toBeNull();
    expect(githubOrgIssueText(permissionsNeeded.install, true)).toBe(
        'Accept the Haus GitHub App’s new permissions on GitHub.'
    );
    expect(githubOrgIssueText(linking.install, true)).toBeNull();
});

test('the page waits for the list and installations alone, and flags a GitHub outage once', () => {
    const waiting = {
        access: undefined,
        accountLogin: null,
        candidates: undefined,
        installations: undefined,
        list: list('acme/web'),
    };

    expect(githubReposState({ ...waiting, error: null })).toEqual({ kind: 'loading' });
    expect(githubReposState({ ...waiting, error: { message: 'Offline' } })).toEqual({
        kind: 'error',
        message: 'Offline',
    });
    expect(ready({ ...waiting, installations: [] }).unavailable).toBe(false);
    expect(
        ready({ access: access('github-unavailable', 'acme/web'), list: list('acme/web') })
            .unavailable
    ).toBe(true);
});
