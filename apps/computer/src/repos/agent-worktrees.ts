import { existsSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import {
    agentRepoBranch,
    agentWorktreeIdleMs,
    type RepoCheckoutSession,
    taskRepoBranch,
    taskRepoBranchPrefix,
} from '@haus/api';
import { withAgentCleanup } from './agent-use.ts';
import { type GitCredentials, runGit, RepoCheckoutError } from './git.ts';
import { type GithubAppGit, githubAppGit } from './github-git.ts';
import { worktreePath, worktreesRoot } from './layout.ts';
import { isWorktreeHeld } from './live-worktrees.ts';
import { verifyRepoFolder } from './repo-clones.ts';
import { deliverRepoRules, repoRulesText } from './repo-rules.ts';
import {
    lastUseMs,
    markSessionGeneration,
    readMarker,
    readSessionGeneration,
    touchWorktree,
    worktreeGitDirs,
    writeMarker,
} from './worktree-marker.ts';
import {
    addWorktree,
    hasLocalWork,
    listWorktrees,
    removeCleanWorktree,
    removeCleanWorktreesOf,
    startPoint,
    withFolderLock,
    worktreeState,
} from './worktree.ts';

export interface AgentCheckout {
    agentId: string;
    dataRoot: string;
    folder: string;
    git: GithubAppGit;
    ref: string | null;
    repository: string;
    serverId: string;
    session: RepoCheckoutSession;
    sessionGeneration: number;
    signal?: AbortSignal;
}

export async function checkoutAgentWorktree(input: AgentCheckout) {
    await verifyRepoFolder(input.folder, input.repository);
    const path = worktreePath(input.dataRoot, input.serverId, input.agentId, input.repository);
    const existing = existsSync(join(path, '.git'));
    if (existing && (await worktreeGitDirs(path)) === null) {
        throw new RepoCheckoutError(
            `The worktree at ${path} no longer belongs to ${input.folder}. Move any work out of it and delete it, then check out again.`
        );
    }
    const before = existing ? await readMarker(path) : null;
    const branch = before?.branch ?? (await sessionBranch(input));
    const fetchFailure = await runGit(['fetch', '--quiet', 'origin'], {
        action: `fetch ${input.repository} into ${input.folder}`,
        credentials: input.git,
        cwd: input.folder,
        signal: input.signal,
    }).then(
        () => null,
        (error: unknown) => {
            if (existing && error instanceof RepoCheckoutError && !input.signal?.aborted) {
                return error.message;
            }
            throw error;
        }
    );
    const added = await addWorktree({
        branch,
        credentials: input.git,
        fetch: 'done',
        folder: input.folder,
        path,
        ref: input.ref,
        signal: input.signal,
    });
    const { ref } = input;
    const moved =
        ref !== null && (added.created ? added.branchKept : before?.ref !== ref)
            ? await resetAgentWorktree({ ...input, branch, path, ref })
            : null;
    await touchWorktree(path);
    await markSessionGeneration(path, input.sessionGeneration);
    return {
        branch,
        fetchFailure,
        from: moved?.from ?? added.start,
        path,
        reused: !added.created,
        rules: await deliverRepoRules(path, input.sessionGeneration),
        session: input.session.kind,
    };
}
export type AgentCheckoutReceipt = Awaited<ReturnType<typeof checkoutAgentWorktree>>;

export function agentCheckoutText(
    receipt: AgentCheckoutReceipt,
    { setup = null, startsThere = false }: { setup?: string | null; startsThere?: boolean } = {}
) {
    const days = agentWorktreeIdleMs / 86_400_000;
    const goes =
        receipt.session === 'task'
            ? `it goes when this Task is archived, or ${days} days after its last use; what you pushed stays on GitHub.`
            : `it goes ${days} days after its last use; the branch stays.`;
    const rules = repoRulesText(receipt.rules);
    return [
        `${receipt.reused ? 'Reused' : 'Made'} the worktree ${receipt.path} on ${receipt.branch}, from ${receipt.from}.`,
        `${startsThere ? 'It is your working directory.' : `Run \`cd ${receipt.path}\` to work there.`} Once nothing in it is uncommitted or unpushed, ${goes}`,
        ...(receipt.fetchFailure === null
            ? []
            : [`It has what was fetched before. ${receipt.fetchFailure}`]),
        ...(setup === null ? [] : [setup]),
        ...(rules === null ? [] : ['', rules]),
    ].join('\n');
}

export async function listAgentWorktrees(root: string) {
    return (await listWorktrees(root)).filter(({ id }) => isAgentId(id));
}

export async function pruneIdleAgentWorktrees(input: {
    dataRoot: string;
    now?: number;
    serverId: string;
}) {
    const root = worktreesRoot(input.dataRoot, input.serverId);
    const now = input.now ?? Date.now();
    const removed: string[] = [];
    const idle = async (path: string) => {
        if (isWorktreeHeld(path)) {
            return false;
        }
        const last = await lastUseMs(path);
        return last !== null && now - last >= agentWorktreeIdleMs;
    };
    for (const worktree of await listAgentWorktrees(root)) {
        if (!(await idle(worktree.path))) {
            continue;
        }
        const credentials = cleanupGit(input, worktree.id);
        if ((await worktreeState(worktree.path, credentials)) !== 'clean') {
            continue;
        }
        const state = await withAgentCleanup(worktree.id, async () =>
            (await idle(worktree.path))
                ? await removeCleanWorktree({
                      credentials: 'fetched',
                      deleteBranch: false,
                      path: worktree.path,
                      root,
                  })
                : 'in-use'
        );
        if (state === 'clean') {
            removed.push(worktree.path);
        }
    }
    return removed;
}

export function removeAgentWorktrees(input: {
    agentId: string;
    dataRoot: string;
    serverId: string;
}) {
    return removeCleanWorktreesOf(worktreesRoot(input.dataRoot, input.serverId), input.agentId, {
        credentials: cleanupGit(input, input.agentId),
        deleteBranch: false,
    });
}

export async function removeArchivedWorktrees(input: {
    agentId: string;
    dataRoot: string;
    generation: number;
    serverId: string;
}) {
    return await withAgentCleanup(input.agentId, () =>
        removeCleanWorktreesOf(worktreesRoot(input.dataRoot, input.serverId), input.agentId, {
            credentials: cleanupGit(input, input.agentId),
            deleteBranch: true,
            spare: async (path) => ((await readSessionGeneration(path)) ?? 0) > input.generation,
        })
    );
}

export function agentWorktreeOf(path: string, root: string) {
    const inside = relative(root, resolve(path));
    if (inside === '' || inside.startsWith('..') || isAbsolute(inside)) {
        return null;
    }
    const [id, owner, name] = inside.split(sep);
    return id && owner && name && isAgentId(id) ? join(root, id, owner, name) : null;
}

export async function touchAgentWorktreeAt(path: string, root: string, sessionGeneration: number) {
    const worktree = agentWorktreeOf(path, root);
    if (worktree !== null) {
        await touchWorktree(worktree);
        await markSessionGeneration(worktree, sessionGeneration);
    }
}

async function sessionBranch(input: AgentCheckout) {
    const { session } = input;
    if (session.kind === 'captain') {
        return agentRepoBranch(input.agentId, input.repository);
    }
    const kept = await runGit(
        [
            'for-each-ref',
            '--count=1',
            '--format=%(refname:lstrip=2)',
            `refs/heads/${taskRepoBranchPrefix(session.shortId)}*`,
        ],
        { action: `list the branches of Task ${session.shortId}`, cwd: input.folder }
    );
    return kept || taskRepoBranch(session.shortId, session.title);
}

function cleanupGit(scope: { dataRoot: string; serverId: string }, agentId: string) {
    const credentials: GitCredentials = githubAppGit(scope.dataRoot, scope.serverId, {
        access: 'read',
        agentId,
    });
    return credentials;
}

function isAgentId(id: string) {
    return id.startsWith('agt_');
}

async function resetAgentWorktree(
    input: AgentCheckout & { branch: string; path: string; ref: string }
) {
    return await withFolderLock(input.folder, async () => {
        if (await hasLocalWork(input.path)) {
            throw new RepoCheckoutError(
                `${input.path} has uncommitted or unpushed work on ${input.branch}, so it was not moved to ${input.ref}. Commit and push it first, or check out without --ref.`
            );
        }
        const from = await startPoint({
            credentials: input.git,
            folder: input.folder,
            ref: input.ref,
        });
        await runGit(['reset', '--hard', '--quiet', from], {
            action: `move ${input.branch} to ${input.ref}`,
            cwd: input.path,
            signal: input.signal,
        });
        await writeMarker(input.path, { branch: input.branch, ref: input.ref });
        return { from };
    });
}
