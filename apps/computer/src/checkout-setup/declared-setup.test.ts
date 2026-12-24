import { afterEach, describe, expect, test } from 'bun:test';
import { mkdtempSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { readDeclaredSetup } from './declared-setup.ts';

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

describe('the setup a repo declares', () => {
    test('comes from the first file that has one', async () => {
        const root = await repoWith({
            [codexFile]: "[setup]\nscript = '''\nbun install\nbun run hydrate\n'''\n",
            'conductor.json': JSON.stringify({ scripts: { run: 'bun run start' } }),
        });

        expect(await readDeclaredSetup(root)).toEqual({
            problems: [],
            setup: { command: 'bun install\nbun run hydrate', file: codexFile },
        });
    });

    test('an older top-level setup_script is the setup', async () => {
        const root = await repoWith({
            [codexFile]: 'setup_script = """\nbun install --frozen-lockfile\n"""\n',
        });

        expect(await readDeclaredSetup(root)).toEqual({
            problems: [],
            setup: { command: 'bun install --frozen-lockfile', file: codexFile },
        });
    });

    test('a malformed file is skipped with the reason and the other still counts', async () => {
        const root = await repoWith({
            [codexFile]: '[setup\nscript = "bun install"',
            'conductor.json': '{ "scripts": { "setup": "bun install" } }',
        });

        expect(await readDeclaredSetup(root)).toEqual({
            problems: [`Haus skipped ${codexFile}: it is not valid TOML.`],
            setup: { command: 'bun install', file: 'conductor.json' },
        });
    });

    test('a value of the wrong kind is a problem that names it', async () => {
        const root = await repoWith({ 'conductor.json': '{ "scripts": { "setup": 3 } }' });

        expect(await readDeclaredSetup(root)).toEqual({
            problems: ['Haus skipped conductor.json: scripts.setup has a value it cannot use.'],
            setup: null,
        });
    });

    test('a repo that declares nothing has no setup or problems', async () => {
        expect(await readDeclaredSetup(await repoWith({}))).toEqual({ problems: [], setup: null });
    });
});
