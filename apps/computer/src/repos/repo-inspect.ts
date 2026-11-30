import { constants, existsSync, realpathSync } from 'node:fs';
import { access, mkdir, stat } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { RepoCheckoutFound } from '@haus/api';
import { hasCode } from '../durable-json.ts';
import { gitOutput, githubRepositoryOfRemote, readOrigin, RepoCheckoutError } from './git.ts';
import { reposRoot, worktreesRoot } from './layout.ts';
import { directories } from './repo-clones.ts';

const scanLimit = 500;

export async function inspectRepoFolder(path: string) {
    if (!existsSync(path)) {
        throw new RepoCheckoutError(`${path} does not exist on this Computer.`);
    }
    const top = await gitOutput(['rev-parse', '--show-toplevel'], path);
    if (top === null) {
        throw new RepoCheckoutError(`${path} is not a git checkout.`);
    }
    const folder = realpathSync(top);
    const [gitDir, commonDir] = await Promise.all(
        ['--git-dir', '--git-common-dir'].map((flag) =>
            gitOutput(['rev-parse', '--path-format=absolute', flag], folder)
        )
    );
    if (gitDir && commonDir && resolve(gitDir) !== resolve(commonDir)) {
        throw new RepoCheckoutError(`${folder} is a git worktree. Add its main checkout instead.`);
    }
    const url = await readOrigin(folder);
    if (url === null) {
        throw new RepoCheckoutError(`${folder} has no origin remote.`);
    }
    const repository = githubRepositoryOfRemote(url);
    if (repository === null) {
        throw new RepoCheckoutError(`${folder}'s origin ${url} is not a repo on github.com.`);
    }
    const found: RepoCheckoutFound = { path: folder, repository };
    return found;
}

export async function scanRepoCheckouts(path: string) {
    if (!existsSync(path)) {
        throw new RepoCheckoutError(`${path} does not exist on this Computer.`);
    }
    const folder = realpathSync(path);
    if (!(await stat(folder)).isDirectory()) {
        throw new RepoCheckoutError(`${folder} is not a folder.`);
    }
    const itself = await checkoutAt(folder);
    if (itself) {
        return { checkouts: [itself], path: folder };
    }
    const checkouts: RepoCheckoutFound[] = [];
    for (const name of await directories(folder)) {
        if (checkouts.length >= scanLimit) {
            break;
        }
        const found = await checkoutAt(join(folder, name));
        if (found) {
            checkouts.push(found);
        }
    }
    return { checkouts, path: folder };
}

export async function prepareReposFolder(
    path: string | null,
    scope: { dataRoot: string; serverId: string }
) {
    const fallback = reposRoot(scope.dataRoot, scope.serverId);
    const target = path ?? fallback;
    await mkdir(target, { mode: 0o700, recursive: true }).catch((cause: unknown) => {
        throw new RepoCheckoutError(
            hasCode(cause, 'EEXIST') || hasCode(cause, 'ENOTDIR')
                ? `${target} is a file, not a folder.`
                : `Haus Computer could not create ${target}: ${errorText(cause)}`
        );
    });
    await access(target, constants.W_OK).catch(() => {
        throw new RepoCheckoutError(`Haus Computer cannot write to ${target}.`);
    });
    const real = realpathSync(target);
    return {
        isDefault: path === null || real === realOrSelf(fallback),
        path: real,
    };
}

export async function hausWorktreesOf(
    folder: string,
    scope: { dataRoot: string; serverId: string }
) {
    if (!existsSync(join(folder, '.git'))) {
        return [];
    }
    const listing = await gitOutput(['worktree', 'list', '--porcelain'], folder);
    if (listing === null) {
        return [];
    }
    const root = realOrSelf(worktreesRoot(scope.dataRoot, scope.serverId));
    return listing
        .split('\n')
        .filter((line) => line.startsWith('worktree '))
        .map((line) => line.slice('worktree '.length))
        .filter((path) => existsSync(path) && realOrSelf(path).startsWith(`${root}/`))
        .sort();
}

async function checkoutAt(path: string) {
    if (!existsSync(join(path, '.git'))) {
        return null;
    }
    try {
        const found = await inspectRepoFolder(path);
        return found.path === realpathSync(path) ? found : null;
    } catch (cause) {
        if (cause instanceof RepoCheckoutError) {
            return null;
        }
        throw cause;
    }
}

function realOrSelf(path: string) {
    return existsSync(path) ? realpathSync(path) : path;
}

function errorText(cause: unknown) {
    return cause instanceof Error ? cause.message : String(cause);
}
