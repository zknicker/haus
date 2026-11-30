import type { RepoGithubAccess, RepoGithubAccessStatus, RepoList } from '@haus/api';
import type { ChipProps } from '@heroui/react';
import { githubInstallationSettingsUrl } from '../connections/built-in/github/github-installation-model.ts';

export const repoAccessChips = {
    'app-needs-access': { color: 'warning', label: 'App access needed' },
    'github-not-connected': { color: 'default', label: 'GitHub not connected' },
    'github-unavailable': { color: 'default', label: 'GitHub unavailable' },
    ready: { color: 'success', label: 'Ready' },
} as const satisfies Record<RepoGithubAccessStatus, { color: ChipProps['color']; label: string }>;

export type RepoAccessFix =
    | { kind: 'connect' }
    | { connectionId: string; kind: 'connection' | 'install' }
    | { kind: 'settings'; url: string };

export function repoAccessFix(
    access: RepoGithubAccess,
    list: Pick<RepoList, 'canManage' | 'github'>
) {
    if (access.status === 'github-not-connected') {
        return { kind: 'connect' } satisfies RepoAccessFix;
    }
    if (access.status !== 'app-needs-access') {
        return null;
    }
    if (access.installation) {
        return {
            kind: 'settings',
            url: githubInstallationSettingsUrl(access.installation),
        } satisfies RepoAccessFix;
    }
    if (list.github.status === 'not-connected') {
        return { kind: 'connect' } satisfies RepoAccessFix;
    }
    return {
        connectionId: list.github.connectionId,
        kind: list.canManage ? 'install' : 'connection',
    } satisfies RepoAccessFix;
}

export function repoRowDescription(
    repo: Pick<RepoList['repos'][number], 'devices' | 'githubAccess'>
) {
    const folders = repoFolderSummary(repo);
    const status = repo.githubAccess.status;
    return status === 'ready' ? folders : `${repoAccessChips[status].label} · ${folders}`;
}

export function repoFolderSummary(repo: Pick<RepoList['repos'][number], 'devices'>) {
    if (repo.devices.length === 0) {
        return 'No folders yet';
    }
    return repo.devices
        .map((folder) => {
            const name = folder.computerName ?? 'Unnamed device';
            return folder.state && folder.state !== 'present'
                ? `${name} (${folderStateLabels[folder.state]})`
                : name;
        })
        .join(', ');
}

export const folderStateLabels = {
    missing: 'missing',
    'other-origin': 'different origin',
} as const;

export function accessSentence(
    status: Exclude<RepoGithubAccessStatus, 'ready'>,
    repository: string
) {
    return accessSentences[status].replace('{repo}', repository);
}

const accessSentences = {
    'app-needs-access':
        'Captains push and open pull requests through the Haus GitHub App, which needs access to {repo}.',
    'github-not-connected':
        'Captains push and open pull requests through the Haus GitHub App. Connect GitHub so they can reach {repo}.',
    'github-unavailable': 'GitHub did not answer, so Haus could not check its access to {repo}.',
} as const;
