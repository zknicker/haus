/** One file of an `apply_patch` call, with the text its hunks show before and after. */
export interface TracePatchFile {
    readonly after: string;
    readonly before: string;
    readonly change: 'add' | 'delete' | 'update';
    readonly path: string;
}

/** The files an `apply_patch` input names, in order; empty for anything else. */
export function readPatchFiles(value: unknown) {
    const files: { after: string[]; before: string[]; change: Change; path: string }[] = [];
    if (typeof value !== 'string') {
        return [] satisfies TracePatchFile[];
    }
    for (const line of value.split('\n')) {
        const [, verb, path] = fileHeader.exec(line) ?? [];
        const change = changes.get(verb ?? '');
        if (change && path) {
            files.push({ after: [], before: [], change, path: path.trim() });
            continue;
        }
        const file = files.at(-1);
        if (!file || line.startsWith('***') || line.startsWith('@@')) {
            continue;
        }
        const text = line.slice(1);
        if (!line.startsWith('+')) {
            file.before.push(text);
        }
        if (!line.startsWith('-')) {
            file.after.push(text);
        }
    }
    return files.map((file) => ({
        ...file,
        after: file.after.join('\n'),
        before: file.before.join('\n'),
    })) satisfies TracePatchFile[];
}

type Change = TracePatchFile['change'];

const fileHeader = /^\*\*\* (Add|Delete|Update) File: (.+)$/u;
const changes = new Map<string, Change>([
    ['Add', 'add'],
    ['Delete', 'delete'],
    ['Update', 'update'],
]);
