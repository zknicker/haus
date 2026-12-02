import { repoFolderPathSchema } from '@haus/api';

export type FolderPathEdit =
    | { kind: 'closed' }
    | { invalid: string | null; kind: 'editing'; path: string }
    | { choice: FolderChoice; kind: 'saving'; path: string }
    | { kind: 'failed'; message: string; path: string };

type FolderChoice = 'default' | 'path';

export type FolderPathEvent =
    | { path: string; type: 'open' }
    | { path: string; type: 'change' }
    | { type: 'submit' }
    | { type: 'use-default' }
    | { type: 'saved' }
    | { message: string; type: 'failed' }
    | { type: 'close' };

export const closedFolderPathEdit: FolderPathEdit = { kind: 'closed' };

export function folderPathEdit(state: FolderPathEdit, event: FolderPathEvent) {
    let next = state;
    switch (event.type) {
        case 'open':
            next = { invalid: null, kind: 'editing', path: event.path };
            break;
        case 'change':
            if (state.kind === 'editing' || state.kind === 'failed') {
                next = { invalid: null, kind: 'editing', path: event.path };
            }
            break;
        case 'submit':
            if (state.kind === 'editing' || state.kind === 'failed') {
                next = submitPath(state.path);
            }
            break;
        case 'use-default':
            if (state.kind === 'editing' || state.kind === 'failed') {
                next = { choice: 'default', kind: 'saving', path: state.path };
            }
            break;
        case 'saved':
            if (state.kind === 'saving') {
                next = closedFolderPathEdit;
            }
            break;
        case 'failed':
            if (state.kind === 'saving') {
                next = { kind: 'failed', message: event.message, path: state.path };
            }
            break;
        case 'close':
            if (state.kind !== 'saving') {
                next = closedFolderPathEdit;
            }
            break;
    }
    return next;
}

export function folderPathError(state: FolderPathEdit) {
    if (state.kind === 'editing') {
        return state.invalid;
    }
    return state.kind === 'failed' ? state.message : null;
}

function submitPath(path: string) {
    const parsed = repoFolderPathSchema.safeParse(path);
    const next: FolderPathEdit = parsed.success
        ? { choice: 'path', kind: 'saving', path: parsed.data }
        : { invalid: 'Enter the folder’s full path, starting with /.', kind: 'editing', path };
    return next;
}
