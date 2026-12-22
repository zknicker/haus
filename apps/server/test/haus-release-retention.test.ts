import { expect, test } from 'bun:test';
import {
    existsSync,
    mkdirSync,
    mkdtempSync,
    readdirSync,
    rmSync,
    symlinkSync,
    utimesSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    pruneHausReleases,
    retainedReleaseCount,
    selectReleasesToPrune,
} from '../../../scripts/prune-haus-server-releases.ts';

const sha = (digit: number) => String(digit).repeat(40);
const release = (digit: number, installedAtMs = digit) => ({ installedAtMs, revision: sha(digit) });

test('keeps the five newest releases by default', () => {
    expect(retainedReleaseCount).toBe(5);
    const releases = [1, 2, 3, 4, 5, 6, 7].map((digit) => release(digit));
    expect(
        selectReleasesToPrune({ protectedRevisions: [], releases, retainCount: 5 }).sort()
    ).toEqual([sha(1), sha(2)]);
});

test('keeps the current release and its rollback target even when they are oldest', () => {
    const releases = [1, 2, 3, 4, 5, 6, 7, 8].map((digit) => release(digit));
    expect(
        selectReleasesToPrune({
            protectedRevisions: [sha(1), sha(2)],
            releases,
            retainCount: 5,
        }).sort()
    ).toEqual([sha(3)]);
});

test('orders by install time, not by name', () => {
    const releases = [release(9, 100), release(1, 400), release(5, 300), release(3, 200)];
    expect(selectReleasesToPrune({ protectedRevisions: [], releases, retainCount: 2 })).toEqual([
        sha(3),
        sha(9),
    ]);
});

test('prunes only old full-SHA release directories and leaves every other entry', async () => {
    const root = mkdtempSync(join(tmpdir(), 'haus-retention-'));
    const releases = join(root, 'releases');
    mkdirSync(releases);
    for (const digit of [1, 2, 3, 4, 5, 6, 7, 8, 9]) {
        const directory = join(releases, sha(digit));
        mkdirSync(join(directory, 'bin'), { recursive: true });
        writeFileSync(join(directory, 'bin', 'haus-server'), 'binary');
        utimesSync(directory, digit * 1000, digit * 1000);
    }
    const outside = join(root, 'outside');
    mkdirSync(outside);
    symlinkSync(outside, join(releases, 'a'.repeat(40)));
    mkdirSync(join(releases, `.${sha(8)}.tmp123`));
    mkdirSync(join(releases, 'notes'));
    writeFileSync(join(releases, 'b'.repeat(40)), 'a file');
    symlinkSync(join(releases, sha(1)), join(root, 'current'));
    const lines: string[] = [];

    try {
        const removed = await pruneHausReleases({
            activeRevision: sha(1),
            deployRoot: root,
            log: (line) => lines.push(line),
            previousRevision: sha(2),
        });

        expect(removed.sort()).toEqual([sha(3), sha(4)]);
        expect(readdirSync(releases).sort()).toEqual(
            [
                `.${sha(8)}.tmp123`,
                'a'.repeat(40),
                'b'.repeat(40),
                'notes',
                ...[1, 2, 5, 6, 7, 8, 9].map(sha),
            ].sort()
        );
        expect(existsSync(outside)).toBe(true);
        expect(lines).toContain(`Removed old Haus Server release ${sha(3)}.`);
    } finally {
        rmSync(root, { force: true, recursive: true });
    }
});

test('never throws, and removes nothing when current cannot be read as a release', async () => {
    const root = mkdtempSync(join(tmpdir(), 'haus-retention-unsafe-'));
    const releases = join(root, 'releases');
    for (const digit of [1, 2, 3, 4, 5, 6, 7]) {
        mkdirSync(join(releases, sha(digit)), { recursive: true });
    }
    symlinkSync(join(root, 'somewhere-else'), join(root, 'current'));
    const lines: string[] = [];

    try {
        const removed = await pruneHausReleases({
            activeRevision: sha(7),
            deployRoot: root,
            log: (line) => lines.push(line),
            previousRevision: null,
        });
        expect(removed).toEqual([]);
        expect(readdirSync(releases)).toHaveLength(7);
        expect(lines.join('\n')).toContain('::warning::Haus Server release pruning stopped');

        const missing = await pruneHausReleases({
            activeRevision: sha(7),
            deployRoot: join(root, 'missing'),
            log: (line) => lines.push(line),
            previousRevision: null,
        });
        expect(missing).toEqual([]);
    } finally {
        rmSync(root, { force: true, recursive: true });
    }
});
