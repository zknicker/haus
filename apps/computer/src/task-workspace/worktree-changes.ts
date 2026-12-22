import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { gitOutput } from '../repos/git.ts';

const maxCountedFiles = 500;
const maxCountedBytes = 1_000_000;

export async function readWorktreeChanges(worktree: string, ref: string | null) {
    const git = (...args: string[]) => gitOutput(['--no-optional-locks', ...args], worktree);
    const [branch, baseRef, status] = await Promise.all([
        git('symbolic-ref', '--short', '--quiet', 'HEAD'),
        baseRefOf(git, ref),
        git('status', '--porcelain', '-z', '--untracked-files=all'),
    ]);
    const base = baseRef === null ? null : await git('merge-base', 'HEAD', baseRef);
    const diff = await git('diff', '--numstat', '--no-ext-diff', '--no-textconv', base ?? 'HEAD');
    const tracked = (diff ?? '').split('\n').flatMap((line) => {
        const [added, deleted, path] = line.split('\t');
        return path ? [{ added: Number(added) || 0, deleted: Number(deleted) || 0 }] : [];
    });
    const untracked = (status ?? '')
        .split('\0')
        .flatMap((entry) => (entry.startsWith('?? ') ? [entry.slice(3)] : []));
    const added = await Promise.all(
        untracked.slice(0, maxCountedFiles).map((path) => linesIn(join(worktree, path)))
    );
    return {
        additions: sum(tracked.map((file) => file.added)) + sum(added),
        baseRef,
        branch,
        changedFiles: tracked.length + untracked.length,
        deletions: sum(tracked.map((file) => file.deleted)),
        uncommitted: (status ?? '') !== '',
    };
}

async function baseRefOf(git: (...args: string[]) => Promise<string | null>, ref: string | null) {
    if (ref === null) {
        return await git('symbolic-ref', '--short', '--quiet', 'refs/remotes/origin/HEAD');
    }
    for (const candidate of [`origin/${ref}`, ref]) {
        if (await git('rev-parse', '--verify', '--quiet', '--end-of-options', candidate)) {
            return candidate;
        }
    }
    return null;
}

async function linesIn(path: string) {
    try {
        const found = await stat(path);
        if (!found.isFile() || found.size === 0 || found.size > maxCountedBytes) {
            return 0;
        }
        const bytes = await readFile(path);
        if (bytes.includes(0)) {
            return 0;
        }
        const breaks = bytes.reduce((count, byte) => (byte === 10 ? count + 1 : count), 0);
        return bytes.at(-1) === 10 ? breaks : breaks + 1;
    } catch {
        return 0;
    }
}

function sum(values: readonly number[]) {
    return values.reduce((total, value) => total + value, 0);
}
