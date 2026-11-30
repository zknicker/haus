import type { RepoFolder, RepoFolderState, ReposFolder } from '@haus/api';
import { repoFolderStateLabel } from '../settings/repos/repo-row-model.ts';

export function reposFolderDescription(reposFolder: ReposFolder) {
    if (reposFolder.kind === 'chosen') {
        return reposFolder.path;
    }
    return reposFolder.path ? `Default · ${reposFolder.path}` : 'Default';
}

export const repoFolderKindLabels = {
    'haus-clone': 'Haus clone',
    linked: 'Linked',
} as const satisfies Record<RepoFolder['kind'], string>;

export function repoFolderDescription(folder: Pick<RepoFolder, 'kind' | 'path'>) {
    return `${repoFolderKindLabels[folder.kind]} · ${folder.path}`;
}

export function repoFolderIssue(state: RepoFolderState | null) {
    return state && state !== 'present' ? repoFolderStateLabel(state) : null;
}
