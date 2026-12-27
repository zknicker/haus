import type { ToolOutcome } from '../run-context.ts';

const mostBytes = 8000;
const mostCharacters = 300;
const numberedLine = /^ *(\d+)\t/gmu;

type Entry = { readonly lines: Set<number>; readonly path: string } | { readonly text: string };

export class AntigravityDone {
    private readonly entries: Entry[] = [];

    get lines() {
        const lines = this.entries.map(lineOf);
        let bytes = 0;
        const cut = lines.findLastIndex((line) => {
            bytes += Buffer.byteLength(line);
            return bytes > mostBytes;
        });
        return lines.slice(cut + 1);
    }

    ran(toolName: string, input: unknown, { content, isError }: ToolOutcome) {
        const path = viewedPath(input);
        const shown = content.flatMap((part) => (part.type === 'text' ? numbered(part.text) : []));
        if (path === null || shown.length === 0) {
            this.entries.push({
                text: `${toolName} ${short(JSON.stringify(input))}${isError ? ' (failed)' : ''}`,
            });
            return;
        }
        const read = this.entries.find((entry) => 'path' in entry && entry.path === path);
        if (read && 'path' in read) {
            for (const line of shown) {
                read.lines.add(line);
            }
        } else {
            this.entries.push({ lines: new Set(shown), path });
        }
    }

    wrote(text: string) {
        this.entries.push({ text: `wrote: ${short(text.trim().replace(/\s+/gu, ' '))}` });
    }
}

function lineOf(entry: Entry) {
    return 'path' in entry ? `read ${entry.path} lines ${ranges(entry.lines)}` : entry.text;
}

function viewedPath(input: unknown) {
    const isView =
        typeof input === 'object' &&
        input !== null &&
        'command' in input &&
        input.command === 'view' &&
        'path' in input;
    return isView ? String(input.path) : null;
}

function numbered(text: string) {
    return [...text.matchAll(numberedLine)].map(([, line]) => Number(line));
}

function ranges(lines: ReadonlySet<number>) {
    const found: { first: number; last: number }[] = [];
    for (const line of [...lines].toSorted((a, b) => a - b)) {
        const open = found.at(-1);
        if (open?.last === line - 1) {
            open.last = line;
        } else {
            found.push({ first: line, last: line });
        }
    }
    return found.map(({ first, last }) => `${first}-${last}`).join(', ');
}

function short(text: string) {
    return text.length > mostCharacters ? `${text.slice(0, mostCharacters).toWellFormed()}…` : text;
}
