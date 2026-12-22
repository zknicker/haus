import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { WorkspaceCheckout } from '@haus/api';
import { agentWorktreesRoot, worktreePath } from '../repos/layout.ts';
import { directories } from '../repos/repo-clones.ts';
import { readMarker } from '../repos/worktree-marker.ts';
import { readDeclaredCommands } from './declared-commands.ts';
import { worktreePortBase } from './port-blocks.ts';
import type { WorkspaceSetups } from './setups.ts';
import type { WorkspaceTarget } from './workspace-process.ts';
import { readWorktreeChanges } from './worktree-changes.ts';

const maxCheckouts = 20;

interface CheckoutScope {
    dataRoot: string;
    serverId: string;
}

export function checkoutTarget(scope: CheckoutScope, agentId: string, repository: string) {
    const path = worktreePath(scope.dataRoot, scope.serverId, agentId, repository);
    if (!existsSync(join(path, '.git'))) {
        throw new Error(`This Task has no worktree of ${repository} on this Mac.`);
    }
    return { agentId, path, repository } satisfies WorkspaceTarget;
}

export async function readCheckouts(
    scope: CheckoutScope,
    agentId: string,
    setups: WorkspaceSetups
) {
    const repositories = await checkedOut(scope, agentId);
    const checkouts = await Promise.all(
        repositories
            .slice(0, maxCheckouts)
            .map((repository) =>
                readCheckout(scope, checkoutTarget(scope, agentId, repository), setups)
            )
    );
    return checkouts.filter((checkout) => checkout !== null);
}

async function readCheckout(
    { dataRoot }: CheckoutScope,
    { path, repository }: WorkspaceTarget,
    setups: WorkspaceSetups
) {
    const marker = await readMarker(path);
    if (marker === null) {
        return null;
    }
    const declared = await readDeclaredCommands(path);
    const [changes, portBase, setup] = await Promise.all([
        readWorktreeChanges(path, marker.ref),
        worktreePortBase(dataRoot, path),
        setups.state(path, declared.setup),
    ]);
    return {
        ...changes,
        commands: declared.commands.map(({ port: _port, ...command }) => command),
        path,
        portBase,
        problems: declared.problems,
        repository,
        setup,
    } satisfies WorkspaceCheckout;
}

async function checkedOut({ dataRoot, serverId }: CheckoutScope, agentId: string) {
    const root = agentWorktreesRoot(dataRoot, serverId, agentId);
    const owners = await directories(root);
    const found = await Promise.all(
        owners.map(async (owner) =>
            (await directories(join(root, owner)))
                .filter((name) => existsSync(join(root, owner, name, '.git')))
                .map((name) => `${owner}/${name}`)
        )
    );
    return found.flat();
}
