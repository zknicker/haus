import type { GithubInstallation, RepoList, RepoListEntry } from '@haus/api';
import { githubInstallationIssue } from './github-installation-model.ts';

export interface GithubOrgRepo {
    name: string;
    noAccess: boolean;
    repository: string;
}

export type GithubOrgSection =
    | {
          installation: GithubInstallation;
          issue: 'permissions' | 'suspended' | null;
          kind: 'installed';
          owner: string;
          repos: readonly GithubOrgRepo[];
      }
    | { kind: 'not-installed'; owner: string; repos: readonly GithubOrgRepo[] };

export type GithubReposState =
    | { kind: 'loading' }
    | { kind: 'error'; message: string }
    | {
          canManage: boolean;
          connected: boolean;
          kind: 'ready';
          sections: readonly GithubOrgSection[];
          unavailable: boolean;
      };

export function githubReposState(input: {
    error: { message: string } | null;
    installations: readonly GithubInstallation[] | undefined;
    list: RepoList | undefined;
}) {
    let state: GithubReposState = input.error
        ? { kind: 'error', message: input.error.message }
        : { kind: 'loading' };
    const { installations, list } = input;
    if (list && installations) {
        state = {
            canManage: list.canManage,
            connected: list.github.status === 'connected',
            kind: 'ready',
            sections: githubOrgSections({ installations, repos: list.repos }),
            unavailable: list.repos.some(
                (repo) => repo.githubAccess.status === 'github-unavailable'
            ),
        };
    }
    return state;
}

export function githubOrgSections(input: {
    installations: readonly GithubInstallation[];
    repos: readonly RepoListEntry[];
}) {
    const installed = input.installations
        .flatMap((installation) => {
            const issue = githubInstallationIssue(installation);
            if (issue === 'removed') {
                return [];
            }
            const owner = installation.account.login;
            return [
                {
                    installation,
                    issue,
                    kind: 'installed',
                    owner,
                    repos: ownedRepos(input.repos, owner, issue !== 'suspended'),
                } satisfies GithubOrgSection,
            ];
        })
        .sort((left, right) => left.owner.localeCompare(right.owner));
    const covered = new Set(installed.map((section) => ownerKey(section.owner)));
    const orphanOwners = [
        ...new Set(
            input.repos
                .map((repo) => repoOwner(repo.repository))
                .filter((owner) => !covered.has(ownerKey(owner)))
        ),
    ].sort((left, right) => left.localeCompare(right));
    const orphans = orphanOwners.map(
        (owner) =>
            ({
                kind: 'not-installed',
                owner,
                repos: ownedRepos(input.repos, owner, false),
            }) satisfies GithubOrgSection
    );
    return [...installed, ...orphans];
}

export function githubOrgIssueText(section: GithubOrgSection, connected: boolean) {
    if (section.kind === 'not-installed') {
        return connected ? 'The Haus GitHub App isn’t installed on this account.' : null;
    }
    switch (section.issue) {
        case 'suspended':
            return 'The Haus GitHub App is suspended on this account.';
        case 'permissions':
            return 'Accept the Haus GitHub App’s new permissions on GitHub.';
        case null:
            return null;
    }
}

function ownedRepos(repos: readonly RepoListEntry[], owner: string, flagsAccess: boolean) {
    return repos
        .filter((repo) => ownerKey(repoOwner(repo.repository)) === ownerKey(owner))
        .map(
            (repo) =>
                ({
                    name: repo.repository.slice(repo.repository.indexOf('/') + 1),
                    noAccess: flagsAccess && repo.githubAccess.status === 'app-needs-access',
                    repository: repo.repository,
                }) satisfies GithubOrgRepo
        )
        .sort((left, right) => left.name.localeCompare(right.name));
}

function repoOwner(repository: string) {
    return repository.slice(0, repository.indexOf('/'));
}

function ownerKey(owner: string) {
    return owner.toLowerCase();
}
