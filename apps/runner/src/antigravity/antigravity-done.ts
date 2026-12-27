import type { WorkRecord } from '@haus/agent-prompt';
import * as z from 'zod';
import type { ToolOutcome } from '../run-context.ts';

const mostBytes = 8000;
const mostCharacters = 300;
const numberedLine = /^ *(\d+)\t/gmu;
const viewSchema = z.object({
    command: z.literal('view'),
    computer: z.string().optional(),
    path: z.string(),
});

interface View {
    readonly file: string;
    readonly lines: Set<number>;
}
type Entry = View | { readonly text: string };

export class AntigravityDone {
    private readonly entries: Entry[] = [];
    private untouched = new Map<string, View>();

    get record() {
        const lines = this.entries.map(lineOf);
        let bytes = 0;
        const cut = lines.findLastIndex((line) => {
            bytes += Buffer.byteLength(line);
            return bytes > mostBytes;
        });
        const record: WorkRecord = { leftOut: cut + 1, lines: lines.slice(cut + 1) };
        return record;
    }

    ran(toolName: string, input: unknown, { content, isError }: ToolOutcome) {
        const file = viewedFile(input);
        const shown = content.flatMap((part) => (part.type === 'text' ? numbered(part.text) : []));
        if (file === null || shown.length === 0) {
            this.untouched = new Map();
            this.entries.push({
                text: `${toolName} ${short(JSON.stringify(input))}${isError ? ' (failed)' : ''}`,
            });
            return;
        }
        const view = this.untouched.get(file) ?? { file, lines: new Set<number>() };
        if (!this.untouched.has(file)) {
            this.untouched.set(file, view);
            this.entries.push(view);
        }
        for (const line of shown) {
            view.lines.add(line);
        }
    }

    wrote(text: string) {
        this.entries.push({ text: `wrote: ${short(text.trim().replace(/\s+/gu, ' '))}` });
    }
}

function lineOf(entry: Entry) {
    return 'file' in entry ? `read ${entry.file}, lines ${ranges(entry.lines)}` : entry.text;
}

function viewedFile(input: unknown) {
    const view = viewSchema.safeParse(input).data;
    return view ? `${view.path}${view.computer ? ` on ${view.computer}` : ''}` : null;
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
