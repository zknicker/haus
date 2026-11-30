import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { checkoutAgentWorktree } from './agent-worktrees.ts';
import { gitSucceeds, RepoCheckoutError } from './git.ts';
import { githubAppGit } from './github-git.ts';
import { worktreePath } from './layout.ts';
import { answerRepoFolderOperation } from './repo-folder-requests.ts';
import { git, registerRepoFixture } from './repo.fixture.ts';

const repos = registerRepoFixture();

describe('remove-clone', () => {
    test("deletes Haus's clone in the default or chosen Repos folder, once", async () => {
        const fixture = repos();
        const scope = { dataRoot: fixture.dataRoot, serverId: 'srv_1' };
        const byDefault = fixture.folder(
            join(fixture.dataRoot, 'servers', 'srv_1', 'repos', 'acme', 'app')
        );
        const chosenFolder = join(fixture.root, 'volumes', 'code');
        const chosen = fixture.folder(join(chosenFolder, 'acme', 'app'));
        const remove = (path: string, reposFolder: string | null) =>
            answerRepoFolderOperation(
                { kind: 'remove-clone', path, reposFolder, repository: 'Acme/App' },
                scope
            );

        expect(await remove(byDefault, null)).toEqual({
            kind: 'remove-clone',
            path: byDefault,
            removed: true,
        });
        expect(existsSync(byDefault)).toBe(false);
        expect(await remove(byDefault, null)).toEqual({
            kind: 'remove-clone',
            path: byDefault,
            removed: false,
        });
        expect(await remove(chosen, chosenFolder)).toEqual({
            kind: 'remove-clone',
            path: chosen,
            removed: true,
        });
        expect(existsSync(chosen)).toBe(false);
    });

    test('leaves a checkout outside the Repos folder, or of another repo, on disk', async () => {
        const fixture = repos();
        const scope = { dataRoot: fixture.dataRoot, serverId: 'srv_1' };
        const mine = fixture.folder();
        const other = fixture.folder(
            join(fixture.dataRoot, 'servers', 'srv_1', 'repos', 'acme', 'app')
        );
        git(other, 'remote', 'set-url', 'origin', 'https://github.com/acme/other.git');
        const remove = (path: string) =>
            answerRepoFolderOperation(
                { kind: 'remove-clone', path, reposFolder: null, repository: 'acme/app' },
                scope
            );

        expect(await remove(mine)).toEqual({
            error: `${mine} is not Haus's clone of acme/app in this Device's Repos folder, so Haus Computer leaves it on disk. Delete it yourself if you no longer need it.`,
            kind: 'failed',
        });
        expect(await remove(other)).toEqual({
            error: `${other} is a checkout of acme/other, not acme/app, so Haus Computer leaves it on disk.`,
            kind: 'failed',
        });
        expect(existsSync(mine) && existsSync(other)).toBe(true);
    });

    test('refuses while a Haus worktree of the clone exists, naming it', async () => {
        const fixture = repos();
        const scope = { dataRoot: fixture.dataRoot, serverId: 'srv_1' };
        const clone = fixture.folder(
            join(fixture.dataRoot, 'servers', 'srv_1', 'repos', 'acme', 'app')
        );
        const receipt = await checkoutAgentWorktree({
            ...scope,
            agentId: 'agt_alpha',
            folder: clone,
            git: githubAppGit(scope.dataRoot, scope.serverId, {
                access: 'write',
                invocationId: 'inv_t',
            }),
            ref: null,
            repository: 'acme/app',
            sessionGeneration: 1,
        });

        expect(
            await answerRepoFolderOperation(
                { kind: 'remove-clone', path: clone, reposFolder: null, repository: 'acme/app' },
                scope
            )
        ).toEqual({
            error: `Haus still has worktrees of ${clone}: ${receipt.path}. Remove the clone once they are gone.`,
            kind: 'failed',
        });
        expect(existsSync(clone)).toBe(true);
    });

    test('a checkout started with the removal keeps a working worktree or never makes one', async () => {
        const fixture = repos();
        const scope = { dataRoot: fixture.dataRoot, serverId: 'srv_1' };
        const clone = fixture.folder(
            join(fixture.dataRoot, 'servers', 'srv_1', 'repos', 'acme', 'app')
        );
        const worktree = worktreePath(scope.dataRoot, scope.serverId, 'agt_alpha', 'acme/app');

        const [checkout, removal] = await Promise.allSettled([
            checkoutAgentWorktree({
                ...scope,
                agentId: 'agt_alpha',
                folder: clone,
                git: githubAppGit(scope.dataRoot, scope.serverId, {
                    access: 'write',
                    invocationId: 'inv_t',
                }),
                ref: null,
                repository: 'acme/app',
                sessionGeneration: 1,
            }),
            answerRepoFolderOperation(
                { kind: 'remove-clone', path: clone, reposFolder: null, repository: 'acme/app' },
                scope
            ),
        ]);

        expect([
            {
                checkout: 'made',
                removal: {
                    error: `Haus still has worktrees of ${clone}: ${worktree}. Remove the clone once they are gone.`,
                    kind: 'failed',
                },
                worktree: 'working',
            },
            {
                checkout: 'refused',
                removal: { kind: 'remove-clone', path: clone, removed: true },
                worktree: 'absent',
            },
        ]).toContainEqual({
            checkout: checkoutOutcome(checkout),
            removal: removal.status === 'fulfilled' ? removal.value : removal.reason,
            worktree: (await gitSucceeds(['status'], worktree))
                ? 'working'
                : existsSync(join(worktree, '.git'))
                  ? 'broken'
                  : 'absent',
        });
    });
});

function checkoutOutcome(result: PromiseSettledResult<unknown>) {
    if (result.status === 'fulfilled') {
        return 'made';
    }
    return result.reason instanceof RepoCheckoutError ? 'refused' : result.reason;
}
