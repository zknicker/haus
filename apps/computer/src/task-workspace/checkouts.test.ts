import { expect, test } from 'bun:test';
import { appendFile, mkdir, open, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { git } from '../repos/repo.fixture.ts';
import {
    lastUseMs,
    touchWorktree,
    worktreeGitDirs,
    writeMarker,
} from '../repos/worktree-marker.ts';
import { rankPaths } from './file-search.ts';
import { installedApps } from './installed-apps.ts';
import { createOutputRing } from './output-ring.ts';
import { clashingPort } from './port-clash.ts';
import { registerWorkspaceFixture, repository } from './task-workspace.fixture.ts';

const workspaceWith = registerWorkspaceFixture();

test('a checkout counts what changed since its base, committed or not', async () => {
    const fixture = await workspaceWith({
        '.gitignore': 'ignored.log\n',
        'notes.md': 'one\ntwo\nthree\n',
    });
    const { path } = await fixture.checkout();
    const mac = fixture.start();
    const untouched = (await mac.read()).checkouts[0];
    await writeFile(join(path, 'notes.md'), 'one\nthree\n');
    git(path, 'commit', '--quiet', '--all', '-m', 'drop two');
    await appendFile(join(path, 'notes.md'), 'four\nfive\n');
    await writeFile(join(path, 'new.ts'), 'export {};\nlast line');
    await writeFile(join(path, 'ignored.log'), 'noise\n');
    const used = new Date(Date.now() - 86_400_000);
    await touchWorktree(path, used);
    const before = await lastUseMs(path);
    const changed = (await mac.read()).checkouts[0];

    expect(untouched).toMatchObject({
        additions: 0,
        baseRef: 'origin/main',
        branch: 'haus/k3mq7xta-fix-it',
        changedFiles: 0,
        commands: [],
        deletions: 0,
        path,
        problems: [],
        repository,
        setup: { state: 'none' },
        uncommitted: false,
    });
    expect(changed).toMatchObject({
        additions: 4,
        changedFiles: 2,
        deletions: 1,
        uncommitted: true,
    });
    expect(await lastUseMs(path)).toBe(before);
});

test('each worktree keeps its own ten ports', async () => {
    const fixture = await workspaceWith({});
    await fixture.checkout('agt_alpha');
    await fixture.checkout('agt_beta');
    const mac = fixture.start();
    const base = async (agentId: string) => (await mac.read(agentId)).checkouts[0]?.portBase;
    const [alpha, beta] = await Promise.all([base('agt_alpha'), base('agt_beta')]);

    expect(alpha).toBeGreaterThanOrEqual(13_000);
    expect(Math.abs((alpha ?? 0) - (beta ?? 0))).toBeGreaterThanOrEqual(10);
    expect(await base('agt_alpha')).toBe(alpha);
});

test('a worktree keeps its ports when its marker is written again while they are in use', async () => {
    const fixture = await workspaceWith({});
    const { branch, path } = await fixture.checkout();
    const mac = fixture.start();
    const base = async () => (await mac.read()).checkouts[0]?.portBase;
    const claimed = await base();
    const server = Bun.serve({ fetch: () => new Response(null), port: claimed });
    try {
        await writeMarker(path, { branch, ref: 'main' });
        expect(await base()).toBe(claimed);
    } finally {
        await server.stop(true);
    }
});

test('a reader that opened the marker before it changed still reads all of it', async () => {
    const fixture = await workspaceWith({});
    const { branch, path } = await fixture.checkout();
    const reader = await open(
        join((await worktreeGitDirs(path))?.admin ?? '', 'haus-worktree.json')
    );
    try {
        await writeMarker(path, { branch, ref: 'main' });
        expect(JSON.parse(await reader.readFile('utf8'))).toEqual({ branch, ref: null });
    } finally {
        await reader.close();
    }
});

test('files finds tracked and new files, best matches first, and leaves out ignored ones', async () => {
    const fixture = await workspaceWith({
        '.gitignore': 'dist\n',
        'src/task-panel.tsx': '',
        'src/tasks/panel/index.ts': '',
        'src/unrelated.ts': '',
    });
    const { path } = await fixture.checkout();
    await mkdir(join(path, 'dist'));
    await writeFile(join(path, 'dist', 'task-panel.js'), '');
    await writeFile(join(path, 'task-panel.md'), '');
    const mac = fixture.start();

    expect(
        await mac.answer({ agentId: 'agt_alpha', kind: 'files', query: 'task pan', repository })
    ).toEqual({
        kind: 'files',
        paths: ['task-panel.md', 'src/task-panel.tsx', 'src/tasks/panel/index.ts'],
    });
});

test('a search ranks a name over a folder over scattered letters and stops at 50', () => {
    const paths = ['app/store/index.ts', 'store.ts', 'src/some-torn-ears.ts', 'app/my-store.ts'];

    expect(rankPaths(paths, 'store')).toEqual([
        'store.ts',
        'app/my-store.ts',
        'app/store/index.ts',
        'src/some-torn-ears.ts',
    ]);
    expect(rankPaths(paths, 'zzz')).toEqual([]);
    expect(
        rankPaths(
            Array.from({ length: 80 }, (_, index) => `f${index}`),
            'f'
        )
    ).toHaveLength(50);
});

test('installed apps are the ones in the shared and personal Applications folders', async () => {
    const { root } = await workspaceWith({});
    await mkdir(join(root, 'Shared', 'Zed.app'), { recursive: true });
    await mkdir(join(root, 'home', 'Applications', 'Cursor.app'), { recursive: true });
    const apps = installedApps(join(root, 'home'), join(root, 'Shared'));

    expect(apps.get('zed')).toBe(join(root, 'Shared', 'Zed.app'));
    expect(apps.get('cursor')).toBe(join(root, 'home', 'Applications', 'Cursor.app'));
    expect(apps.has('ghostty')).toBe(false);
});

test('output keeps its newest lines and reads without terminal codes', () => {
    const ring = createOutputRing();
    ring.append('\u001b[32mready\u001b[0m\n10%\r55%\r100%\r\ndone\n');
    expect(ring.read()).toBe('ready\n100%\ndone\n');

    for (let line = 0; line < 60_000; line += 1) {
        ring.append(`line ${line}\n`);
    }
    expect(ring.read().length).toBeLessThanOrEqual(100_000);
    expect(ring.read()).toEndWith('line 59998\nline 59999\n');
    expect(ring.tail(2, 100)).toBe('line 59998\nline 59999');
});

test.each([
    ['Error: listen EADDRINUSE: address already in use :::3000', 3000],
    ['Error: Port 5273 is already in use', 5273],
    ['error: Failed to start server. Is port 4100 in use?', 4100],
    ['listen tcp 127.0.0.1:8080: bind: address already in use', 8080],
    ['Bind for 0.0.0.0:5432 failed: port is already allocated', 5432],
    ['TypeError: undefined is not a function (server.ts:3000)', null],
])('%p names port %p', (text, port) => {
    expect(clashingPort(text)).toBe(port);
});
