import { relativizeWorkspacePath } from '@haus/api';

export interface TracePath {
    readonly dir: string;
    readonly name: string;
    readonly path: string;
}

export function readTracePath(raw: string): TracePath {
    const path = relativizeWorkspacePath(raw.trim());
    const trimmed = path.replace(/\/+$/u, '');
    const slash = trimmed.lastIndexOf('/');
    if (slash === -1) {
        return { dir: '', name: trimmed, path };
    }
    return { dir: trimmed.slice(0, slash) || '/', name: trimmed.slice(slash + 1), path };
}

export function basenameOf(path: string): string {
    return readTracePath(path).name;
}
