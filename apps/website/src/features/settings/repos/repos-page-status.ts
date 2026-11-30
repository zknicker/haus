import type { RepoList, RepoListEntry } from '@haus/api';

export type ServerGithubProblem =
    | { kind: 'github-not-connected' }
    | { connectionId: string; kind: 'no-installation' }
    | { count: number; kind: 'unreachable' }
    | { kind: 'unavailable' };

export type ReposPageStatus =
    | { kind: 'loading' }
    | { kind: 'error'; message: string }
    | { canManage: boolean; kind: 'empty'; problem: ServerGithubProblem | null }
    | {
          canManage: boolean;
          kind: 'ready';
          problem: ServerGithubProblem | null;
          repos: readonly RepoListEntry[];
      };

export function reposPageStatus(read: {
    data: RepoList | undefined;
    error: { message: string } | null;
}) {
    let status: ReposPageStatus = read.error
        ? { kind: 'error', message: read.error.message }
        : { kind: 'loading' };
    if (read.data) {
        const { canManage, repos } = read.data;
        const problem = serverGithubProblem(read.data);
        status =
            repos.length === 0
                ? { canManage, kind: 'empty', problem }
                : { canManage, kind: 'ready', problem, repos };
    }
    return status;
}

export function serverGithubProblem(list: Pick<RepoList, 'github' | 'repos'>) {
    if (list.github.status === 'not-connected') {
        return { kind: 'github-not-connected' } satisfies ServerGithubProblem;
    }
    if (!list.github.hasLiveInstallation) {
        return {
            connectionId: list.github.connectionId,
            kind: 'no-installation',
        } satisfies ServerGithubProblem;
    }
    const count = list.repos.filter(
        (repo) => repo.githubAccess.status === 'app-needs-access'
    ).length;
    if (count > 0) {
        return { count, kind: 'unreachable' } satisfies ServerGithubProblem;
    }
    if (list.repos.some((repo) => repo.githubAccess.status === 'github-unavailable')) {
        return { kind: 'unavailable' } satisfies ServerGithubProblem;
    }
    return null;
}

export function serverGithubProblemText(problem: ServerGithubProblem) {
    switch (problem.kind) {
        case 'github-not-connected':
            return {
                description: 'Haus clones, fetches, and pushes through the Haus GitHub App.',
                title: 'GitHub is not connected',
            };
        case 'no-installation':
            return {
                description: 'Install it on the GitHub accounts that own your repositories.',
                title: 'The Haus GitHub App is not installed',
            };
        case 'unreachable':
            return {
                description: 'Grant it access on GitHub so Captains can clone and push to them.',
                title: `The Haus GitHub App can’t reach ${problem.count} ${problem.count === 1 ? 'repository' : 'repositories'}`,
            };
        case 'unavailable':
            return {
                description: 'Haus could not check its access to your repositories.',
                title: 'GitHub did not answer',
            };
    }
}
