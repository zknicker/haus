import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readDeclaredCommands } from './declared-commands.ts';

const roots: string[] = [];

afterEach(async () => {
    for (const root of roots.splice(0)) {
        await rm(root, { force: true, recursive: true });
    }
});

async function repoWith(files: Record<string, string>) {
    const root = mkdtempSync(join(tmpdir(), 'haus-declared-'));
    roots.push(root);
    for (const [file, text] of Object.entries(files)) {
        await mkdir(dirname(join(root, file)), { recursive: true });
        await writeFile(join(root, file), text);
    }
    return root;
}

const codexFile = '.codex/environments/environment.toml';
const launchFile = '.claude/launch.json';

describe('the commands a repo declares', () => {
    test('come from all three files, with setup from the first that has one', async () => {
        const root = await repoWith({
            [codexFile]: [
                'version = 1',
                '[setup]',
                "script = '''",
                'bun install',
                'bun run hydrate',
                "'''",
                '[[actions]]',
                'name = "dev app"',
                'icon = "run"',
                'command = "VITE_PORT=$(dev-port) bun run dev"',
            ].join('\n'),
            [launchFile]: [
                '{',
                '  // The web preview.',
                '  "version": "0.0.1",',
                '  "configurations": [',
                '    { "name": "web", "runtimeExecutable": "bun", "runtimeArgs": ["run", "web dev"], "port": 5273, },',
                '    { "name": "attached", "url": "http://localhost:9000" },',
                '  ],',
                '}',
            ].join('\n'),
            'conductor.json': JSON.stringify({ scripts: { run: 'bun run start' } }),
        });

        expect(await readDeclaredCommands(root)).toEqual({
            commands: [
                {
                    command: 'bun run start',
                    id: 'conductor:Run',
                    name: 'Run',
                    port: null,
                    source: 'conductor',
                },
                {
                    command: 'VITE_PORT=$(dev-port) bun run dev',
                    id: 'codex-environment:dev app',
                    name: 'dev app',
                    port: null,
                    source: 'codex-environment',
                },
                {
                    command: "bun run 'web dev'",
                    id: 'claude-launch:web',
                    name: 'web',
                    port: 5273,
                    source: 'claude-launch',
                },
            ],
            problems: [],
            setup: { command: 'bun install\nbun run hydrate', file: codexFile },
        });
    });

    test('an older top-level setup_script is the setup', async () => {
        const root = await repoWith({
            [codexFile]: 'setup_script = """\nbun install --frozen-lockfile\n"""\n',
        });

        expect(await readDeclaredCommands(root)).toEqual({
            commands: [],
            problems: [],
            setup: { command: 'bun install --frozen-lockfile', file: codexFile },
        });
    });

    test('the same command line lists once and keeps the port another file gives it', async () => {
        const root = await repoWith({
            [codexFile]: '[[actions]]\nname = "dev"\ncommand = "bun  run dev"\n',
            [launchFile]: JSON.stringify({
                configurations: [
                    {
                        name: 'dev',
                        port: 3000,
                        runtimeArgs: ['run', 'dev'],
                        runtimeExecutable: 'bun',
                    },
                    { name: 'dev', runtimeArgs: ['run', 'api'], runtimeExecutable: 'bun' },
                    { name: 'dev', runtimeArgs: ['run', 'docs'], runtimeExecutable: 'bun' },
                ],
            }),
        });

        const { commands } = await readDeclaredCommands(root);
        expect(commands.map(({ command, id, port }) => ({ command, id, port }))).toEqual([
            { command: 'bun  run dev', id: 'codex-environment:dev', port: 3000 },
            { command: 'bun run api', id: 'claude-launch:dev', port: null },
            { command: 'bun run docs', id: 'claude-launch:dev#2', port: null },
        ]);
    });

    test('a malformed file is skipped with the reason and the others still count', async () => {
        const root = await repoWith({
            [codexFile]: '[setup\nscript = "bun install"',
            [launchFile]: '{ "configurations": [{ "name": "web", "port": "5273" }] }',
            'conductor.json': '{ "scripts": { "setup": "bun install" } }',
        });

        expect(await readDeclaredCommands(root)).toEqual({
            commands: [],
            problems: [
                `Haus skipped ${codexFile}: it is not valid TOML.`,
                `Haus skipped ${launchFile}: configurations.0.port has a value it cannot use.`,
            ],
            setup: { command: 'bun install', file: 'conductor.json' },
        });
    });

    test('a command line too long to show is a problem, not a broken workspace', async () => {
        const runtimeArgs = ['run', 'x'.repeat(4000)];
        const root = await repoWith({
            [launchFile]: JSON.stringify({
                configurations: [{ name: 'web', runtimeArgs, runtimeExecutable: 'bun' }],
            }),
        });

        expect(await readDeclaredCommands(root)).toEqual({
            commands: [],
            problems: [
                `Haus skipped ${launchFile}: configurations.0.runtimeArgs has a value it cannot use.`,
            ],
            setup: null,
        });
    });

    test('a repo that declares nothing has no commands, setup or problems', async () => {
        expect(await readDeclaredCommands(await repoWith({}))).toEqual({
            commands: [],
            problems: [],
            setup: null,
        });
    });
});
