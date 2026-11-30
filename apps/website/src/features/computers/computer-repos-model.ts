import type { RepoFolderState, ReposFolder } from '@haus/api';

export function reposFolderDescription(reposFolder: ReposFolder) {
    if (reposFolder.kind === 'chosen') {
        return homePath(reposFolder.path);
    }
    return reposFolder.path ? `Default · ${homePath(reposFolder.path)}` : 'Default';
}

export function repoFolderIssue(state: RepoFolderState | null) {
    return state === 'missing' ? 'Missing' : null;
}

export function homePath(path: string) {
    return path.replace(homePrefix, '~');
}

const homePrefix = /^\/(?:Users|home)\/[^/]+(?=\/|$)/u;
