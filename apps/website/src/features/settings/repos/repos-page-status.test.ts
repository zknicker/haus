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
        serverGithubProblem({ github: connected, repos: [needsAccess, unavailable, needsAccess] })
    ).toEqual({ count: 2, kind: 'unreachable' });
    expect(serverGithubProblem({ github: connected, repos: [ready, unavailable] })).toEqual({
        kind: 'unavailable',
    });
    expect(serverGithubProblem({ github: connected, repos: [ready] })).toBeNull();
    expect(serverGithubProblem({ github: connected, repos: [] })).toBeNull();
});

test('the unreachable banner counts repositories', () => {
    expect(serverGithubProblemText({ count: 1, kind: 'unreachable' }).title).toBe(
        'The Haus GitHub App can’t reach 1 repository'
    );
    expect(serverGithubProblemText({ count: 3, kind: 'unreachable' }).title).toBe(
        'The Haus GitHub App can’t reach 3 repositories'
    );
});
