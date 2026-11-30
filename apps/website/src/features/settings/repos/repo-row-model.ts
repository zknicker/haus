import type { RepoFolderState, RepoListEntry } from '@haus/api';

export function repoWhereItLives(repo: Pick<RepoListEntry, 'devices'>) {
    if (repo.devices.length === 0) {
        return 'On no device yet · cloned when needed';
    }
    return `On ${repo.devices.map((device) => device.computerName ?? 'Unnamed device').join(', ')}`;
}

export interface RepoRowProblem {
    label: string;
}

export function repoRowProblem(repo: Pick<RepoListEntry, 'devices' | 'githubAccess'>) {
    if (repo.githubAccess.status === 'app-needs-access') {
        return { label: 'No App access' } satisfies RepoRowProblem;
    }
    for (const { state } of repo.devices) {
        if (state && state !== 'present') {
            return { label: repoFolderStateLabel(state) } satisfies RepoRowProblem;
        }
    }
    return null;
}

export function repoFolderStateLabel(state: Exclude<RepoFolderState, 'present'>) {
    return state === 'missing' ? 'Folder missing' : 'Different origin';
}
