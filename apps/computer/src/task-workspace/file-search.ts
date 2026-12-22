import { runGit } from '../repos/git.ts';

const maxFound = 50;
const listingMs = 10_000;

export function createFileSearch() {
    const listings = new Map<string, { at: number; paths: Promise<string[]> }>();

    function pathsOf(worktree: string) {
        const now = Date.now();
        for (const [path, listing] of listings) {
            if (now - listing.at > listingMs) {
                listings.delete(path);
            }
        }
        const current = listings.get(worktree);
        if (current) {
            return current.paths;
        }
        const paths = listFiles(worktree);
        listings.set(worktree, { at: now, paths });
        paths.catch(() => listings.delete(worktree));
        return paths;
    }

    return async (worktree: string, query: string) => rankPaths(await pathsOf(worktree), query);
}

export function rankPaths(paths: readonly string[], query: string) {
    const words = query.toLowerCase().split(/\s+/u).filter(Boolean);
    const scored: { path: string; score: number }[] = [];
    for (const path of paths) {
        const score = scoreOf(path, words);
        if (score !== null) {
            scored.push({ path, score });
        }
    }
    return scored
        .sort(
            (a, b) =>
                a.score - b.score || a.path.length - b.path.length || a.path.localeCompare(b.path)
        )
        .slice(0, maxFound)
        .map(({ path }) => path);
}

async function listFiles(worktree: string) {
    const list = async (...flags: string[]) =>
        (
            await runGit(['--no-optional-locks', 'ls-files', '-z', ...flags], {
                action: 'list the files',
                cwd: worktree,
            })
        )
            .split('\0')
            .filter(Boolean);
    const [listed, deleted] = await Promise.all([
        list('--cached', '--others', '--exclude-standard'),
        list('--deleted'),
    ]);
    const gone = new Set(deleted);
    return [...new Set(listed)].filter((path) => !gone.has(path));
}

function scoreOf(path: string, words: readonly string[]) {
    if (words.length === 0) {
        return path.split('/').length;
    }
    const whole = path.toLowerCase();
    const name = whole.slice(whole.lastIndexOf('/') + 1);
    let total = 0;
    for (const word of words) {
        const score = wordScore(whole, name, word);
        if (score === null) {
            return null;
        }
        total += score;
    }
    return total;
}

function wordScore(whole: string, name: string, word: string) {
    if (name === word || whole === word) {
        return 0;
    }
    if (name.startsWith(word)) {
        return 1;
    }
    if (name.includes(word)) {
        return 2;
    }
    if (whole.includes(word)) {
        return 3;
    }
    const inName = spreadOf(name, word);
    if (inName !== null) {
        return 4 + inName;
    }
    const inPath = spreadOf(whole, word);
    return inPath === null ? null : 6 + inPath;
}

function spreadOf(text: string, word: string) {
    let at = -1;
    let first = -1;
    for (const letter of word) {
        at = text.indexOf(letter, at + 1);
        if (at === -1) {
            return null;
        }
        first = first === -1 ? at : first;
    }
    return 1 - word.length / (at - first + 1);
}
