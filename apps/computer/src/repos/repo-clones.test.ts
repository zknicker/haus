import { expect, test } from 'bun:test';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { planCheckout } from './checkout-plan.ts';
import { cloneRepo } from './repo-clones.ts';
import { git, githubUrl, registerRepoFixture } from './repo.fixture.ts';

const repos = registerRepoFixture();

test('a folder source checks out there; a clone source names <reposFolder>/<owner>/<name>', () => {
    const plan = (source: Parameters<typeof planCheckout>[0]['source']) =>
        planCheckout({ defaultReposFolder: '/data/repos', repository: 'Acme/App', source });

    expect(plan({ kind: 'folder', path: '/code/app' })).toEqual({
        kind: 'folder',
        path: '/code/app',
    });
    expect(plan({ kind: 'clone', reposFolder: null })).toEqual({
        kind: 'clone',
        target: '/data/repos/acme/app',
    });
    expect(plan({ kind: 'clone', reposFolder: '/Volumes/code' })).toEqual({
        kind: 'clone',
        target: '/Volumes/code/acme/app',
    });
    expect(plan(undefined)).toMatchObject({ kind: 'refused' });
});

test('a missing repo is cloned from github.com into the target, with origin on GitHub', async () => {
    const fixture = repos();
    fixture.routeGithubClones();
    const target = join(fixture.root, 'repos', 'acme', 'app');

    const clone = await cloneRepo({ git: 'none', repository: 'acme/app', target });

    expect(clone).toEqual({ path: target, repository: 'acme/app' });
    expect(git(target, 'config', '--get', 'remote.origin.url')).toBe(githubUrl);
    expect(git(target, 'rev-parse', '--abbrev-ref', 'HEAD')).toBe('main');
    expect(readdirSync(join(fixture.root, 'repos', 'acme'))).toEqual(['app']);
});

test('concurrent first checkouts of one repo make one clone and both reuse it', async () => {
    const fixture = repos();
    fixture.routeGithubClones();
    const target = join(fixture.root, 'repos', 'acme', 'app');
    const input = { git: 'none' as const, repository: 'acme/app', target };

    const [first, second, third] = await Promise.all([
        cloneRepo(input),
        cloneRepo(input),
        cloneRepo(input),
    ]);

    expect(first).toEqual({ path: target, repository: 'acme/app' });
    expect(second).toEqual(first);
    expect(third).toEqual(first);
    expect(readdirSync(join(fixture.root, 'repos', 'acme'))).toEqual(['app']);
});

test('a valid clone already at the target is reused without contacting GitHub', async () => {
    const fixture = repos();
    const target = fixture.folder(join(fixture.root, 'repos', 'acme', 'app'));
    fixture.cutOff(target);

    expect(await cloneRepo({ git: 'none', repository: 'acme/app', target })).toEqual({
        path: target,
        repository: 'acme/app',
    });
});

test('a target holding something else, or a repo GitHub refuses, fails with the reason', async () => {
    const fixture = repos();
    fixture.routeGithubClones();
    const taken = join(fixture.root, 'repos', 'acme', 'app');
    mkdirSync(taken, { recursive: true });
    writeFileSync(join(taken, 'notes.txt'), 'mine');
    const target = join(fixture.root, 'elsewhere', 'acme', 'gone');

    await expect(cloneRepo({ git: 'none', repository: 'acme/app', target: taken })).rejects.toThrow(
        `Haus would clone acme/app into ${taken}, but that folder holds something else.`
    );
    await expect(cloneRepo({ git: 'none', repository: 'acme/gone', target })).rejects.toThrow(
        'Could not clone acme/gone as the Haus GitHub App:'
    );
    expect(readdirSync(join(fixture.root, 'elsewhere', 'acme'))).toEqual([]);
});
