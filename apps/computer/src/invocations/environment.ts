import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { startedByEnvironment } from '../dev-servers/started-by.ts';
import { reminderScriptEnvironment } from '../reminder-script.ts';
import { readGithubBotIdentity } from '../repos/github-bot-identity.ts';
import { agentGitEnvironment, githubAppGit } from '../repos/github-git.ts';
import { worktreePath } from '../repos/layout.ts';

export async function invocationEnvironment(
    agentsRoot: string,
    command: { agentId: string; invocationId: string; startRepo: string | null },
    operationCwd: string | undefined
) {
    const { agentId, invocationId } = command;
    const { dataRoot, serverId } = agentsRootParts(agentsRoot);
    const agentRoot = join(agentsRoot, agentId);
    const workspace = join(agentRoot, 'workspace');
    const home = join(agentRoot, 'home');
    await Promise.all([
        mkdir(workspace, { mode: 0o700, recursive: true }),
        mkdir(home, { mode: 0o700, recursive: true }),
    ]);
    const worktree =
        command.startRepo && worktreePath(dataRoot, serverId, agentId, command.startRepo);
    const start = worktree && existsSync(join(worktree, '.git')) ? worktree : workspace;
    const identity = await readGithubBotIdentity(dirname(agentsRoot));
    return {
        cwd: operationCwd === undefined ? start : resolve(start, operationCwd),
        env: {
            ...reminderScriptEnvironment(home, dataRoot, serverId),
            ...startedByEnvironment(agentId),
            ...agentGitEnvironment(
                githubAppGit(dataRoot, serverId, { access: 'write', invocationId }),
                identity
            ),
        },
    };
}

function agentsRootParts(agentsRoot: string) {
    const serverRoot = dirname(agentsRoot);
    const serversRoot = dirname(serverRoot);
    if (basename(agentsRoot) !== 'agents' || basename(serversRoot) !== 'servers') {
        throw new Error(`${agentsRoot} is not <dataRoot>/servers/<serverId>/agents.`);
    }
    return { dataRoot: dirname(serversRoot), serverId: basename(serverRoot) };
}
