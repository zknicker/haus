import { afterEach } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { checkoutAgentWorktree } from '../repos/agent-worktrees.ts';
import { githubAppGit } from '../repos/github-git.ts';
import { git, registerRepoFixture } from '../repos/repo.fixture.ts';
import { type CheckoutSetups, createCheckoutSetups } from './checkout-setups.ts';

export const repository = 'acme/app';

export function registerSetupFixture() {
    const repos = registerRepoFixture();
    const open: CheckoutSetups[] = [];
    afterEach(async () => {
        for (const setups of open.splice(0)) {
            await setups.close();
        }
    });
    return async (files: Record<string, string>) => {
        const fixture = repos();
        const seed = join(fixture.root, 'seed');
        for (const [file, text] of Object.entries(files)) {
            await mkdir(dirname(join(seed, file)), { recursive: true });
            await writeFile(join(seed, file), text);
        }
        git(seed, 'add', '--all');
        git(seed, 'commit', '--quiet', '--allow-empty', '-m', 'app');
        git(seed, 'push', '--quiet', fixture.remote, 'main');
        const folder = fixture.folder();
        const home = join(fixture.root, 'home');
        await mkdir(home);
        await writeFile(
            join(home, '.bash_profile'),
            `export PATH="${dirname(process.execPath)}:$PATH"\nexport PERSON_SETTING=yes\n`
        );
        const person = { home, shell: '/bin/bash' };
        const scope = { dataRoot: fixture.dataRoot, serverId: 'srv_1' };

        return {
            ...fixture,
            checkout: async (agentId = 'agt_alpha') => {
                const { path } = await checkoutAgentWorktree({
                    ...scope,
                    agentId,
                    folder,
                    git: githubAppGit(scope.dataRoot, scope.serverId, {
                        access: 'write',
                        invocationId: 'inv_checkout',
                    }),
                    ref: null,
                    repository,
                    session: {
                        kind: 'task',
                        shortId: agentId === 'agt_alpha' ? 'k3mq7xta' : 'b7wq2ncd',
                        title: 'Fix it',
                    },
                    sessionGeneration: 1,
                });
                return { agentId, path, repository };
            },
            folder,
            start: (
                limits: { refreshMs?: number; setupTimeoutMs?: number; stopGraceMs?: number } = {}
            ) => {
                const setups = createCheckoutSetups({ ...scope, person, ...limits });
                open.push(setups);
                return setups;
            },
        };
    };
}

export function setupOf(target: { agentId: string; path: string; repository: string }) {
    return { created: true, signal: new AbortController().signal, target, waitMs: 8000 };
}
