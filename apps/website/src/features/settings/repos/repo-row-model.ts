import type { RepoFolderState, RepoListEntry } from '@haus/api';

export function repoWhereItLives(repo: Pick<RepoListEntry, 'devices'>) {
    if (repo.devices.length === 0) {
        return 'On no device yet · cloned when needed';
    }
    return `On ${repo.devices.map((device) => device.computerName ?? 'Unnamed device').join(', ')}`;
}

export type RepoRowProblem = { label: string };

export function repoRowProblem(repo: Pick<RepoListEntry, 'devices' | 'githubAccess'>) {
    if (repo.githubAccess.status === 'app-needs-access') {
        return { label: 'No App access' } satisfies RepoRowProblem;
    }
    const state = repo.devices.find((device) => device.state && device.state !== 'present')?.state;
    return state ? ({ label: repoFolderStateLabel(state) } satisfies RepoRowProblem) : null;
}

export function repoFolderStateLabel(state: Exclude<RepoFolderState, 'present'>) {
    return state === 'missing' ? 'Folder missing' : 'Different origin';
}
