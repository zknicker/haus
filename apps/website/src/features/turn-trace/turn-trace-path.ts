import { relativizeWorkspacePath } from '@haus/api';

export interface TracePath {
    readonly dir: string;
    readonly name: string;
    readonly path: string;
}

export function readTracePath(raw: string) {
    const path = relativizeWorkspacePath(raw.trim());
    const trimmed = path.replace(/\/+$/u, '');
    const slash = trimmed.lastIndexOf('/');
    if (slash === -1) {
        return { dir: '', name: trimmed, path } satisfies TracePath;
    }
    return {
        dir: trimmed.slice(0, slash) || '/',
        name: trimmed.slice(slash + 1),
        path,
    } satisfies TracePath;
}

export function basenameOf(path: string) {
    return readTracePath(path).name;
}
