import type { GithubInstallation, GithubInstallCandidate, RepoAccess, RepoList } from '@haus/api';
import { githubInstallationIssue } from './github-installation-model.ts';

export interface GithubOrgRepo {
    name: string;
    noAccess: boolean;
    repository: string;
}

export type GithubInstall =
    | {
          installation: GithubInstallation;
          issue: 'permissions' | 'suspended' | null;
          kind: 'installed';
      }
    | { kind: 'linking' }
    | { candidate: GithubInstallCandidate; kind: 'linkable' }
    | { kind: 'not-installed' };

export interface GithubOrgSection {
    install: GithubInstall;
    owner: string;
    repos: readonly GithubOrgRepo[];
}

export interface GithubReposInput {
    access: RepoAccess | undefined;
    accountLogin: string | null;
    candidates: readonly GithubInstallCandidate[] | undefined;
    installations: readonly GithubInstallation[] | undefined;
    list: RepoList | undefined;
}

export type GithubReposState =
    | { kind: 'loading' }
    | { kind: 'error'; message: string }
    | {
          account: GithubOrgSection | null;
          kind: 'ready';
          sections: readonly GithubOrgSection[];
          unavailable: boolean;
      };

export function githubReposState(input: GithubReposInput & { error: { message: string } | null }) {
    const { access, accountLogin, candidates = [], error, installations, list } = input;
    let state: GithubReposState = error
        ? { kind: 'error', message: error.message }
        : { kind: 'loading' };
    if (list && installations) {
        const all = githubOrgSections({ access, candidates, installations, list });
        const isAccount = (section: GithubOrgSection) =>
            accountLogin !== null && ownerKey(section.owner) === ownerKey(accountLogin);
        state = {
            account: all.find(isAccount) ?? null,
            kind: 'ready',
            sections: all.filter((section) => !isAccount(section)),
            unavailable:
                access?.repos.some((repo) => repo.githubAccess.status === 'github-unavailable') ??
                false,
        };
    }
    return state;
}

function githubOrgSections(input: {
    access: RepoAccess | undefined;
    candidates: readonly GithubInstallCandidate[];
    installations: readonly GithubInstallation[];
    list: RepoList;
}) {
    const blocked = new Set(
        input.access?.repos.flatMap((repo) =>
            repo.githubAccess.status === 'app-needs-access' ? [repo.repository] : []
        )
    );
    const repositories = input.list.repos.map((repo) => repo.repository);
    const section = (owner: string, install: GithubInstall) => {
        const flagsAccess = install.kind === 'installed' && install.issue !== 'suspended';
        return {
            install,
            owner,
            repos: repositories
                .filter((repository) => ownerKey(repoOwner(repository)) === ownerKey(owner))
                .map((repository) => ({
                    name: repository.slice(repository.indexOf('/') + 1),
                    noAccess: flagsAccess && blocked.has(repository),
                    repository,
                }))
                .sort((left, right) => left.name.localeCompare(right.name)),
        } satisfies GithubOrgSection;
    };
    const linked = input.installations.flatMap((installation) => {
        const install = githubInstall(installation);
        return install ? [{ install, of: installation }] : [];
    });
    const linkedOwners = new Set(linked.map(({ of }) => ownerKey(of.account.login)));
    const linkable = input.candidates
        .filter((candidate) => !linkedOwners.has(ownerKey(candidate.account.login)))
        .map((candidate) => ({
            install: { candidate, kind: 'linkable' } satisfies GithubInstall,
            of: candidate,
        }));
    const installed = [...linked, ...linkable].sort(
        (left, right) => left.of.githubInstallationId - right.of.githubInstallationId
    );
    const covered = new Set(installed.map(({ of }) => ownerKey(of.account.login)));
    const orphans = [...new Set(repositories.map(repoOwner))]
        .filter((owner) => !covered.has(ownerKey(owner)))
        .sort((left, right) => left.localeCompare(right));
    return [
        ...installed.map(({ install, of }) => section(of.account.login, install)),
        ...orphans.map((owner) => section(owner, { kind: 'not-installed' })),
    ];
}

function githubInstall(installation: GithubInstallation) {
    const issue = githubInstallationIssue(installation);
    if (issue === 'removed') {
        return null;
    }
    return installation.connectionId === null
        ? ({ kind: 'linking' } satisfies GithubInstall)
        : ({ installation, issue, kind: 'installed' } satisfies GithubInstall);
}

export function githubOrgIssueText(install: GithubInstall, connected: boolean) {
    if (install.kind === 'not-installed') {
        return connected ? 'The Haus GitHub App isn’t installed on this account.' : null;
    }
    if (install.kind !== 'installed') {
        return null;
    }
    switch (install.issue) {
        case 'suspended':
            return 'The Haus GitHub App is suspended on this account.';
        case 'permissions':
            return 'Accept the Haus GitHub App’s new permissions on GitHub.';
        case null:
            return null;
    }
}

function repoOwner(repository: string) {
    return repository.slice(0, repository.indexOf('/'));
}

function ownerKey(owner: string) {
    return owner.toLowerCase();
}
