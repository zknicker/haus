import { mkdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { startedByEnvironment } from '../dev-servers/started-by.ts';
import { reminderScriptEnvironment } from '../reminder-script.ts';
import { readGithubBotIdentity } from '../repos/github-bot-identity.ts';
import { agentGitEnvironment, githubAppGit } from '../repos/github-git.ts';
import { agentStartFolder } from '../repos/start-folder.ts';

export async function invocationEnvironment(
    agentsRoot: string,
    command: { agentId: string; invocationId: string }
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
    const identity = await readGithubBotIdentity(dirname(agentsRoot));
    return {
        ...reminderScriptEnvironment(home, dataRoot, serverId),
        ...startedByEnvironment(agentId),
        ...agentGitEnvironment(
            githubAppGit(dataRoot, serverId, { access: 'write', invocationId }),
            identity
        ),
    };
}

export function invocationCwd(
    agentsRoot: string,
    command: { agentId: string; startRepo: string | null },
    operationCwd: string | undefined
) {
    const { dataRoot, serverId } = agentsRootParts(agentsRoot);
    const start = agentStartFolder(dataRoot, {
        agentId: command.agentId,
        serverId,
        startRepo: command.startRepo,
    });
    return operationCwd === undefined ? start : resolve(start, operationCwd);
}

function agentsRootParts(agentsRoot: string) {
    const serverRoot = dirname(agentsRoot);
    const serversRoot = dirname(serverRoot);
    if (basename(agentsRoot) !== 'agents' || basename(serversRoot) !== 'servers') {
        throw new Error(`${agentsRoot} is not <dataRoot>/servers/<serverId>/agents.`);
    }
    return { dataRoot: dirname(serversRoot), serverId: basename(serverRoot) };
}
