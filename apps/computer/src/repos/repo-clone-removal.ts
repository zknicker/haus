import { existsSync, realpathSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { RepoCheckoutError } from './git.ts';
import { repoParts, reposRoot } from './layout.ts';
import { withCloneLock } from './repo-clones.ts';
import { hausWorktreesOf, inspectRepoFolder } from './repo-inspect.ts';
import { withFolderLock } from './worktree.ts';

export async function removeHausClone(
    input: { path: string; reposFolder: string | null; repository: string },
    scope: { dataRoot: string; serverId: string }
) {
    return await withCloneLock(input.repository, async () => {
        if (!existsSync(input.path)) {
            return { path: input.path, removed: false };
        }
        const clone = realpathSync(input.path);
        if (!clonePlaces(input, scope).includes(clone)) {
            throw new RepoCheckoutError(
                `${clone} is not Haus's clone of ${input.repository} in this Device's Repos folder, so Haus Computer leaves it on disk. Delete it yourself if you no longer need it.`
            );
        }
        const found = await inspectRepoFolder(clone);
        if (found.path !== clone || found.repository !== input.repository.toLowerCase()) {
            throw new RepoCheckoutError(
                `${clone} is a checkout of ${found.repository}, not ${input.repository}, so Haus Computer leaves it on disk.`
            );
        }
        return await withFolderLock(clone, async () => {
            const worktrees = await hausWorktreesOf(clone, scope);
            if (worktrees.length > 0) {
                throw new RepoCheckoutError(
                    `Haus still has worktrees of ${clone}: ${worktrees.join(', ')}. Remove the clone once they are gone.`
                );
            }
            await rm(clone, { recursive: true });
            return { path: clone, removed: true };
        });
    });
}

function clonePlaces(
    input: { reposFolder: string | null; repository: string },
    scope: { dataRoot: string; serverId: string }
) {
    const { name, owner } = repoParts(input.repository);
    return [reposRoot(scope.dataRoot, scope.serverId), input.reposFolder]
        .filter((root) => root !== null)
        .filter((root) => existsSync(root))
        .map((root) => join(realpathSync(root), owner, name));
}
