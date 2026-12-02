import type { RepoFolderState, ReposFolder } from '@haus/api';

export function reposFolderValue(reposFolder: ReposFolder) {
    return reposFolder.kind === 'chosen' ? homePath(reposFolder.path) : 'Haus default';
}

export function repoFolderIssue(state: RepoFolderState | null) {
    return state === 'missing' ? 'Missing' : null;
}

export function homePath(path: string) {
    return path.replace(homePrefix, '~');
}

const homePrefix = /^\/(?:Users|home)\/[^/]+(?=\/|$)/u;
