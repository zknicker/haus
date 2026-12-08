import { readFile } from 'node:fs/promises';

export async function readJsonFile(path: string) {
    try {
        return JSON.parse(await readFile(path, 'utf8')) as unknown;
    } catch (cause) {
        if (hasCode(cause, 'ENOENT')) {
            return null;
        }
        throw cause;
    }
}

export function hasCode(cause: unknown, code: string) {
    return cause instanceof Error && 'code' in cause && cause.code === code;
}
