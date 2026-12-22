import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { WorkspaceCommand } from '@haus/api';
import * as z from 'zod';
import { hasCode } from '../durable-json.ts';

export type DeclaredCommand = WorkspaceCommand & { port: number | null };

export interface DeclaredSetup {
    command: string;
    file: string;
}

interface Declaration {
    commands: Omit<DeclaredCommand, 'id'>[];
    setup: string | null;
}

interface Source {
    file: string;
    format: 'JSON' | 'TOML';
    read: (text: string) => Declaration;
}

const maxCommands = 50;
const script = z.string().trim().max(4000);
const name = z.string().trim().min(1).max(200);

const conductorSchema = z.object({
    scripts: z.object({ run: script.optional(), setup: script.optional() }).optional(),
});

const codexSchema = z.object({
    actions: z.array(z.object({ command: script, name })).optional(),
    setup: z.object({ script: script.optional() }).optional(),
    setup_script: script.optional(),
});

const configurationSchema = z
    .object({
        name,
        port: z.number().int().min(1).max(65_535).optional(),
        runtimeArgs: z.array(z.string()).optional(),
        runtimeExecutable: z.string().trim().min(1).optional(),
    })
    .transform(({ runtimeArgs, runtimeExecutable, ...configuration }) => ({
        ...configuration,
        command: runtimeExecutable
            ? [runtimeExecutable, ...(runtimeArgs ?? [])].map(shellWord).join(' ')
            : null,
    }))
    .refine(({ command }) => command === null || script.safeParse(command).success, {
        path: ['runtimeArgs'],
    });

const launchSchema = z.object({ configurations: z.array(configurationSchema).optional() });

const sources: Source[] = [
    {
        file: 'conductor.json',
        format: 'JSON',
        read: (text: string) => {
            const { scripts } = conductorSchema.parse(JSON.parse(text));
            return {
                commands: scripts?.run
                    ? [{ command: scripts.run, name: 'Run', port: null, source: 'conductor' }]
                    : [],
                setup: scripts?.setup || null,
            } satisfies Declaration;
        },
    },
    {
        file: '.codex/environments/environment.toml',
        format: 'TOML',
        read: (text: string) => {
            const environment = codexSchema.parse(Bun.TOML.parse(text));
            return {
                commands: (environment.actions ?? []).map((action) => ({
                    ...action,
                    port: null,
                    source: 'codex-environment' as const,
                })),
                setup: environment.setup?.script || environment.setup_script || null,
            } satisfies Declaration;
        },
    },
    {
        file: '.claude/launch.json',
        format: 'JSON',
        read: (text: string) => {
            const { configurations } = launchSchema.parse(Bun.JSONC.parse(text));
            return {
                commands: (configurations ?? []).flatMap(({ command, name: called, port }) =>
                    command === null
                        ? []
                        : [
                              {
                                  command,
                                  name: called,
                                  port: port ?? null,
                                  source: 'claude-launch' as const,
                              },
                          ]
                ),
                setup: null,
            } satisfies Declaration;
        },
    },
];

export async function readDeclaredCommands(worktree: string) {
    const read = await Promise.all(
        sources.map(async (source) => {
            const text = await readFile(join(worktree, source.file), 'utf8').catch(
                (cause: unknown) => {
                    if (['EISDIR', 'ENOENT', 'ENOTDIR'].some((code) => hasCode(cause, code))) {
                        return null;
                    }
                    throw cause;
                }
            );
            return text === null ? null : declarationOf(source, text);
        })
    );
    const found = read.filter((entry) => entry !== null);
    const setups = found.flatMap(({ declaration, file }) =>
        declaration.setup ? [{ command: declaration.setup, file } satisfies DeclaredSetup] : []
    );
    return {
        commands: distinctCommands(found.flatMap(({ declaration }) => declaration.commands)),
        problems: found.flatMap(({ problem }) => (problem === null ? [] : [problem])),
        setup: setups.at(0) ?? null,
    };
}
export type DeclaredCommands = Awaited<ReturnType<typeof readDeclaredCommands>>;

function declarationOf(source: Source, text: string) {
    const { file } = source;
    try {
        return { declaration: source.read(text), file, problem: null };
    } catch (cause) {
        return {
            declaration: { commands: [], setup: null } satisfies Declaration,
            file,
            problem: `Haus skipped ${file}: ${problemOf(cause, source.format)}`.slice(0, 500),
        };
    }
}

function problemOf(cause: unknown, format: string) {
    if (cause instanceof z.ZodError) {
        const [issue] = cause.issues;
        const at = issue?.path.join('.');
        return at ? `${at} has a value it cannot use.` : 'it holds no settings.';
    }
    return `it is not valid ${format}.`;
}

function distinctCommands(declared: readonly Omit<DeclaredCommand, 'id'>[]) {
    const byLine = new Map<string, DeclaredCommand>();
    const ids = new Set<string>();
    for (const command of declared) {
        const line = command.command.replace(/\s+/gu, ' ');
        const earlier = byLine.get(line);
        if (earlier) {
            byLine.set(line, { ...earlier, port: earlier.port ?? command.port });
        } else if (line !== '') {
            const id = distinctId(`${command.source}:${command.name}`.slice(0, 190), ids);
            byLine.set(line, { ...command, id });
        }
    }
    return [...byLine.values()].slice(0, maxCommands);
}

function distinctId(wanted: string, taken: Set<string>) {
    let id = wanted;
    for (let copy = 2; taken.has(id); copy += 1) {
        id = `${wanted}#${copy}`;
    }
    taken.add(id);
    return id;
}

function shellWord(word: string) {
    return /^[\w@%+=:,./-]+$/u.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`;
}
