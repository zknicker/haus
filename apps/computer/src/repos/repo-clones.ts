import { randomUUID } from 'node:crypto';
import { existsSync, realpathSync } from 'node:fs';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import type { RepoCheckoutFound } from '@haus/api';
import { hasCode } from '../durable-json.ts';
import { serialized } from '../serialized.ts';
import {
    type GitCredentials,
    githubRepositoryOfRemote,
    readOrigin,
    RepoCheckoutError,
    runGit,
} from './git.ts';

export interface RepoClone {
    git: GitCredentials;
    repository: string;
    signal?: AbortSignal;
    target: string;
}

export async function cloneRepo(input: RepoClone) {
    return await withCloneLock(input.repository, async () => {
        if (!(await isEmptyOrMissing(input.target))) {
            await reusableClone(input.target, input.repository);
        } else {
            await cloneInto(input);
        }
        const clone: RepoCheckoutFound = {
            path: realpathSync(input.target),
            repository: input.repository,
        };
        return clone;
    });
}

export async function withCloneLock<T>(repository: string, operation: () => Promise<T>) {
    return await serialized(`clone:${repository.toLowerCase()}`, operation);
}

export async function verifyRepoFolder(path: string, repository: string) {
    if (!existsSync(path)) {
        throw new RepoCheckoutError(`The repo folder ${path} is gone.`);
    }
    const url = await readOrigin(path);
    if (url === null) {
        throw new RepoCheckoutError(`${path} has no origin remote.`);
    }
    if (githubRepositoryOfRemote(url) !== repository.toLowerCase()) {
        throw new RepoCheckoutError(`${path} is a clone of ${url}, not ${repository}.`);
    }
}

export async function directories(path: string) {
    try {
        const entries = await readdir(path, { withFileTypes: true });
        return entries
            .filter((entry) => entry.isDirectory() && !isStagingClone(entry.name))
            .map((entry) => entry.name)
            .sort();
    } catch (cause) {
        if (hasCode(cause, 'ENOENT')) {
            return [];
        }
        throw cause;
    }
}

async function reusableClone(target: string, repository: string) {
    const url = existsSync(join(target, '.git')) ? await readOrigin(target) : null;
    if (url === null || githubRepositoryOfRemote(url) !== repository.toLowerCase()) {
        throw new RepoCheckoutError(
            `Haus would clone ${repository} into ${target}, but that folder holds something else. Move it away, or change this Device's Repos folder, then check out again.`
        );
    }
}

async function cloneInto(input: RepoClone) {
    const parent = dirname(input.target);
    await mkdir(parent, { mode: 0o700, recursive: true });
    const staging = join(parent, `.${basename(input.target)}.${randomUUID()}.clone`);
    try {
        await runGit(['clone', '--quiet', `https://github.com/${input.repository}.git`, staging], {
            action: `clone ${input.repository} as the Haus GitHub App`,
            credentials: input.git,
            cwd: parent,
            signal: input.signal,
        });
        await rename(staging, input.target);
    } finally {
        await rm(staging, { force: true, recursive: true });
    }
}

async function isEmptyOrMissing(path: string) {
    try {
        return (await readdir(path)).length === 0;
    } catch (cause) {
        if (hasCode(cause, 'ENOENT')) {
            return true;
        }
        if (hasCode(cause, 'ENOTDIR')) {
            return false;
        }
        throw cause;
    }
}

function isStagingClone(name: string) {
    return name.startsWith('.') && name.endsWith('.clone');
}
