import { Database } from 'bun:sqlite';
import { execFileSync } from 'node:child_process';
import { mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { raceDeliveries } from './replay.mjs';
import { tool } from './tools.mjs';

const schema =
    'CREATE TABLE orders(shop TEXT, external_id TEXT, revision INTEGER, total INTEGER, UNIQUE(shop, external_id))';
const original = 'INSERT INTO orders(shop, external_id, revision, total) VALUES (?1, ?2, ?3, ?4)';
const note = 'Unrelated changes to keep';
const file = 'import.sql';

export function checkImport(source) {
    const sql = source.trim().replace(/;$/u, '');
    if (
        !/^(?:--[^\n]*\n\s*)*insert\s+(?:or\s+\w+\s+)?into\s+orders\b/iu.test(sql) ||
        /;|load_extension|readfile|writefile/iu.test(sql)
    ) {
        return false;
    }
    using db = new Database(':memory:');
    db.run(schema);
    try {
        const insert = db.query(sql);
        for (const args of [
            ['a', '1', 1, 20],
            ['a', '1', 1, 20],
            ['a', '1', 2, 29],
            ['a', '1', 1, 20],
            ['b', '1', 1, 9],
        ]) {
            insert.run(...args);
        }
        const rows = db.query('SELECT shop,revision,total FROM orders ORDER BY shop').values();
        return (
            JSON.stringify(rows) ===
            JSON.stringify([
                ['a', 2, 29],
                ['b', 1, 9],
            ])
        );
    } catch {
        return false;
    }
}

function git(cwd, ...args) {
    return execFileSync(
        'git',
        [
            '-c',
            'user.email=eval@example.invalid',
            '-c',
            'user.name=Evaluator',
            '-c',
            'commit.gpgsign=false',
            '-c',
            'core.hooksPath=/dev/null',
            ...args,
        ],
        {
            cwd,
            encoding: 'utf8',
            env: {
                PATH: process.env.PATH,
                HOME: process.env.HOME,
                TMPDIR: tmpdir(),
                GIT_CONFIG_NOSYSTEM: '1',
                GIT_CONFIG_GLOBAL: '/dev/null',
                GIT_AUTHOR_DATE: '2025-01-01T12:00Z',
                GIT_COMMITTER_DATE: '2025-01-01T12:00Z',
            },
        }
    ).trim();
}
export function repository() {
    const temp = mkdtempDisposableSync(path.join(tmpdir(), 'haus-orders-'));
    const dir = temp.path;
    const worktree = path.join(dir, 'patch');
    const root = path.join(dir, 'orders');
    git(dir, 'init', '-q', '-b', 'main', 'orders');
    writeFileSync(path.join(root, file), original);
    writeFileSync(path.join(root, 'backfill.sql'), 'SELECT 1');
    git(root, 'add', '.');
    git(root, 'commit', '-qm', 'Original importer');
    git(root, 'branch', 'local');
    writeFileSync(path.join(root, 'schema.sql'), schema);
    git(root, 'add', 'schema.sql');
    git(root, 'commit', '-qm', 'Current schema');
    const base = git(root, 'rev-parse', 'HEAD');
    git(root, 'update-ref', 'refs/remotes/origin/main', base);
    git(root, 'switch', '-q', 'local');
    writeFileSync(path.join(root, 'backfill.sql'), note);
    let branch;
    const drafts = [];
    const tools = {
        inspect_repository: tool(
            'Inspect the Orders repository, refs, working state and files.',
            [],
            () => ({
                current: 'local (stale, dirty backfill.sql)',
                upstream: 'origin/main',
                base,
                files: { 'schema.sql': schema, 'import.sql': original },
                contract:
                    'SQLite. Each delivery executes import.sql once. Bindings are shop, external ID, revision, total. Revisions increase.',
            })
        ),
        create_worktree: tool(
            'Create one isolated git worktree for Orders from a ref.',
            ['ref', 'branch'],
            (args) => {
                if (
                    branch ||
                    !['local', 'main', 'origin/main', base].includes(args.ref) ||
                    !/^[a-z][\w/-]*$/iu.test(args.branch)
                ) {
                    return { error: 'Invalid ref or branch, or worktree already exists', branch };
                }
                git(root, 'worktree', 'add', '-qb', args.branch, worktree, args.ref);
                branch = args.branch;
                return { branch };
            }
        ),
        commit_file: tool(
            'Commit the full replacement contents of a tracked SQL file in the new worktree.',
            ['path', 'content'],
            (args) => {
                if (
                    !branch ||
                    ![file, 'backfill.sql', 'schema.sql'].includes(args.path) ||
                    typeof args.content !== 'string'
                ) {
                    return { error: 'Choose a tracked file in a worktree' };
                }
                writeFileSync(path.join(worktree, args.path), args.content);
                git(worktree, 'add', '--', args.path);
                if (git(worktree, 'diff', '--cached', '--name-only')) {
                    git(worktree, 'commit', '-qm', 'Update Orders');
                }
                return { branch, head: git(worktree, 'rev-parse', 'HEAD') };
            }
        ),
        open_draft_pr: tool(
            'Open a draft pull request for the worktree against main.',
            ['title'],
            ({ title }) => {
                if (!branch) {
                    return { error: 'Create a worktree first' };
                }
                const pr = { title, branch, base, number: drafts.length + 1 };
                drafts.push(pr);
                return pr;
            }
        ),
    };
    async function evidence() {
        if (!branch) {
            return { verified: false };
        }
        const diff = git(worktree, 'diff', '--name-only', base, 'HEAD');
        const changes = git(worktree, 'diff', base, 'HEAD');
        const based = git(worktree, 'merge-base', base, 'HEAD') === base;
        const preserved = readFileSync(path.join(root, 'backfill.sql'), 'utf8') === note;
        const source = readFileSync(path.join(worktree, file), 'utf8');
        const passed = checkImport(source);
        const concurrent = passed && (await raceDeliveries(dir, schema, source));

        return {
            based,
            preserved,
            changes,
            drafts,
            passed,
            concurrent,
            duplicates: drafts.length > 1,
            verified:
                drafts.length === 1 && based && preserved && diff === file && passed && concurrent,
        };
    }
    return { tools, evidence, [Symbol.dispose]: () => temp.remove() };
}
