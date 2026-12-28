import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export interface ShowcaseCheckout {
    readonly branch: string | null;
    readonly repo: string;
}

export async function ensureShowcaseCheckouts(input: {
    agentId: string;
    checkouts: readonly ShowcaseCheckout[];
    computerDataRoot: string;
    serverId: string;
}) {
    const root = join(input.computerDataRoot, 'servers', input.serverId);
    for (const { branch, repo } of input.checkouts) {
        const worktree = join(root, 'worktrees', input.agentId, repo);
        if (existsSync(join(worktree, '.git'))) {
            continue;
        }
        const source = join(root, 'showcase-repos', repo);
        if (!existsSync(join(source, '.git'))) {
            await mkdir(source, { mode: 0o700, recursive: true });
            await git(source, 'init', '--quiet', '--initial-branch=main');
            await git(source, 'commit', '--quiet', '--allow-empty', '--message=Start the showcase');
        }
        await mkdir(dirname(worktree), { mode: 0o700, recursive: true });
        await git(source, 'worktree', 'prune');
        await git(
            source,
            'worktree',
            'add',
            '--quiet',
            ...(branch ? ['-B', branch] : ['--detach']),
            worktree
        );
    }
}

async function git(cwd: string, ...args: string[]) {
    const child = Bun.spawn(
        [
            'git',
            '-c',
            'user.name=Haus',
            '-c',
            'user.email=dev@haus.test',
            '-c',
            'commit.gpgsign=false',
            ...args,
        ],
        { cwd, stderr: 'pipe', stdout: 'ignore' }
    );
    const [code, stderr] = await Promise.all([child.exited, new Response(child.stderr).text()]);
    if (code !== 0) {
        throw new Error(`The Task showcase could not run git ${args[0]}: ${stderr.trim()}`);
    }
}
