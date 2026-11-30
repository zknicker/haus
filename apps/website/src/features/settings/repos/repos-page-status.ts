import type { RepoList, RepoListEntry } from '@haus/api';
import { githubInstallationSettingsUrl } from '../github/github-installation-model.ts';

export type UnreachableFix =
    | { kind: 'manage-access'; url: string }
    | { connectionId: string; kind: 'grant-on-github' };

export type ServerGithubProblem =
    | { kind: 'github-not-connected' }
    | { connectionId: string; kind: 'no-installation' }
    | { fix: UnreachableFix; kind: 'unreachable'; repositories: readonly string[] }
    | { kind: 'unavailable' };

const namedRepositories = 3;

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
    const unreachable = list.repos.flatMap((repo) =>
        repo.githubAccess.status === 'app-needs-access'
            ? [{ installation: repo.githubAccess.installation, repository: repo.repository }]
            : []
    );
    const [first] = unreachable;
    if (first) {
        const fix: UnreachableFix = first.installation
            ? { kind: 'manage-access', url: githubInstallationSettingsUrl(first.installation) }
            : { connectionId: list.github.connectionId, kind: 'grant-on-github' };
        return {
            fix,
            kind: 'unreachable',
            repositories: unreachable.map((repo) => repo.repository),
        } satisfies ServerGithubProblem;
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
        case 'unreachable': {
            const count = problem.repositories.length;
            return {
                description: `Grant it access to ${repositoryList(problem.repositories)} on GitHub so Captains can clone and push to ${count === 1 ? 'it' : 'them'}.`,
                title: `The Haus GitHub App can’t reach ${count} ${count === 1 ? 'repository' : 'repositories'}`,
            };
        }
        case 'unavailable':
            return {
                description: 'Haus could not check its access to your repositories.',
                title: 'GitHub did not answer',
            };
    }
}

function repositoryList(repositories: readonly string[]) {
    const named = repositories.slice(0, namedRepositories);
    const more = repositories.length - named.length;
    if (more > 0) {
        return `${named.join(', ')} and ${more} more`;
    }
    const last = named.at(-1);
    return named.length > 1 ? `${named.slice(0, -1).join(', ')} and ${last}` : (last ?? '');
}
