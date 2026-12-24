/** One file of an `apply_patch` call, with the text its hunks show before and after. */
export interface TracePatchFile {
    readonly after: string;
    readonly before: string;
    readonly change: 'add' | 'delete' | 'update';
    /** Where a moved file was; `path` is where it is now. */
    readonly movedFrom: string | null;
    readonly path: string;
}

/** The files an `apply_patch` input names, each once, in order; empty for anything else. */
export function readPatchFiles(value: unknown) {
    if (typeof value !== 'string') {
        return [] satisfies TracePatchFile[];
    }
    const files = new Map<string, OpenFile>();
    let file: OpenFile | undefined;
    for (const line of value.split('\n')) {
        const [, verb, path] = fileHeader.exec(line) ?? [];
        const change = changes.get(verb ?? '');
        if (change && path) {
            const named = path.trim();
            file = files.get(named) ?? {
                after: [],
                before: [],
                change,
                movedFrom: null,
                path: named,
            };
            files.set(named, file);
            continue;
        }
        const target = moveHeader.exec(line)?.[1]?.trim();
        if (file && target) {
            file.movedFrom ??= file.path;
            file.path = target;
            continue;
        }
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
    return [...files.values()].map((entry) => ({
        ...entry,
        after: entry.after.join('\n'),
        before: entry.before.join('\n'),
    })) satisfies TracePatchFile[];
}

type Change = TracePatchFile['change'];

interface OpenFile {
    after: string[];
    before: string[];
    change: Change;
    movedFrom: string | null;
    path: string;
}

const fileHeader = /^\*\*\* (Add|Delete|Update) File: (.+)$/u;
const moveHeader = /^\*\*\* Move to: (.+)$/u;
const changes = new Map<string, Change>([
    ['Add', 'add'],
    ['Delete', 'delete'],
    ['Update', 'update'],
]);
