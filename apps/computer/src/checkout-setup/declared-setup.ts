import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import * as z from 'zod';
import { hasCode } from '../durable-json.ts';

export interface DeclaredSetup {
    command: string;
    file: string;
}

interface Source {
    file: string;
    format: 'JSON' | 'TOML';
    read: (text: string) => string | undefined;
}

const script = z.string().trim().max(4000).optional();

const conductorSchema = z.object({ scripts: z.object({ setup: script }).optional() });

const codexSchema = z.object({
    setup: z.object({ script }).optional(),
    setup_script: script,
});

const sources: Source[] = [
    {
        file: 'conductor.json',
        format: 'JSON',
        read: (text) => conductorSchema.parse(JSON.parse(text)).scripts?.setup,
    },
    {
        file: '.codex/environments/environment.toml',
        format: 'TOML',
        read: (text) => {
            const { setup, setup_script } = codexSchema.parse(Bun.TOML.parse(text));
            return setup?.script || setup_script;
        },
    },
];

export async function readDeclaredSetup(worktree: string) {
    const problems: string[] = [];
    let setup: DeclaredSetup | null = null;
    for (const source of sources) {
        const { file, format } = source;
        const text = await readFile(join(worktree, file), 'utf8').catch((cause: unknown) => {
            if (['EISDIR', 'ENOENT', 'ENOTDIR'].some((code) => hasCode(cause, code))) {
                return null;
            }
            throw cause;
        });
        try {
            const command = text === null ? undefined : source.read(text);
            setup ??= command ? { command, file } : null;
        } catch (cause) {
            problems.push(`Haus skipped ${file}: ${problemOf(cause, format)}`);
        }
    }
    return { problems, setup };
}

function problemOf(cause: unknown, format: string) {
    if (cause instanceof z.ZodError) {
        const at = cause.issues[0]?.path.join('.');
        return at ? `${at} has a value it cannot use.` : 'it holds no settings.';
    }
    return `it is not valid ${format}.`;
}
