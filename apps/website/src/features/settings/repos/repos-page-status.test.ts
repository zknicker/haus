import { expect, test } from 'bun:test';
import type { RepoList, RepoListEntry } from '@haus/api';
import {
    reposPageStatus,
    serverGithubProblem,
    serverGithubProblemText,
} from './repos-page-status.ts';

const connected = {
    connectionId: 'mcp_github',
    hasLiveInstallation: true,
    status: 'connected',
} as const;
const ready: RepoListEntry = {
    devices: [],
    githubAccess: { status: 'ready' },
    repository: 'a/ready',
};
const needsAccess: RepoListEntry = {
    devices: [],
    githubAccess: { installation: null, status: 'app-needs-access' },
    repository: 'a/blocked',
};
const selected: RepoListEntry = {
    devices: [],
    githubAccess: {
        installation: {
            account: { id: 77, login: 'acme', type: 'Organization' },
            githubInstallationId: 5201,
        },
        status: 'app-needs-access',
    },
    repository: 'acme/widgets',
};
const unavailable: RepoListEntry = {
    devices: [],
    githubAccess: { status: 'github-unavailable' },
    repository: 'a/unknown',
};

test('the page is blank while loading and says why when the read failed', () => {
    expect(reposPageStatus({ data: undefined, error: null })).toEqual({ kind: 'loading' });
    expect(reposPageStatus({ data: undefined, error: { message: 'Down' } })).toEqual({
        kind: 'error',
        message: 'Down',
    });
});

test('a loaded list is empty only when it has no repos, and keeps data over a refetch error', () => {
    const list: RepoList = { canManage: true, github: connected, repos: [] };
    expect(reposPageStatus({ data: list, error: null })).toEqual({
        canManage: true,
        kind: 'empty',
        problem: null,
    });
    expect(
        reposPageStatus({ data: { ...list, repos: [ready] }, error: { message: 'Down' } })
    ).toEqual({ canManage: true, kind: 'ready', problem: null, repos: [ready] });
});

test('one Server-wide problem, the most basic first', () => {
    expect(
        serverGithubProblem({ github: { status: 'not-connected' }, repos: [needsAccess] })
    ).toEqual({ kind: 'github-not-connected' });
    expect(
        serverGithubProblem({
            github: { ...connected, hasLiveInstallation: false },
            repos: [needsAccess],
        })
    ).toEqual({ connectionId: 'mcp_github', kind: 'no-installation' });
    expect(
        serverGithubProblem({ github: connected, repos: [needsAccess, unavailable, selected] })
    ).toEqual({
        fix: { connectionId: 'mcp_github', kind: 'grant-on-github' },
        kind: 'unreachable',
        repositories: ['a/blocked', 'acme/widgets'],
    });
    expect(serverGithubProblem({ github: connected, repos: [selected, needsAccess] })).toEqual({
        fix: {
            kind: 'manage-access',
            url: 'https://github.com/organizations/acme/settings/installations/5201',
        },
        kind: 'unreachable',
        repositories: ['acme/widgets', 'a/blocked'],
    });
    expect(serverGithubProblem({ github: connected, repos: [ready, unavailable] })).toEqual({
        kind: 'unavailable',
    });
    expect(serverGithubProblem({ github: connected, repos: [ready] })).toBeNull();
    expect(serverGithubProblem({ github: connected, repos: [] })).toBeNull();
});

test('the unreachable banner counts the repositories and names the first few', () => {
    const fix = { connectionId: 'mcp_github', kind: 'grant-on-github' } as const;
    const text = (repositories: string[]) =>
        serverGithubProblemText({ fix, kind: 'unreachable', repositories });

    expect(text(['a/one'])).toEqual({
        description: 'Grant it access to a/one on GitHub so Captains can clone and push to it.',
        title: 'The Haus GitHub App can’t reach 1 repository',
    });
    expect(text(['a/one', 'a/two', 'a/three'])).toEqual({
        description:
            'Grant it access to a/one, a/two and a/three on GitHub so Captains can clone and push to them.',
        title: 'The Haus GitHub App can’t reach 3 repositories',
    });
    expect(text(['a/one', 'a/two', 'a/three', 'a/four', 'a/five']).description).toBe(
        'Grant it access to a/one, a/two, a/three and 2 more on GitHub so Captains can clone and push to them.'
    );
});
