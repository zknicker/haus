import type { TaskWorkspaceAnswer, TaskWorkspaceOperation } from '@haus/api';
import { ComputerUnavailableError } from '../computers/computer-replies.ts';
import type { ComputerConnections } from '../computers/connections.ts';
import type { WorkspaceAccess } from './workspace-access.ts';
import { TaskWorkspaceRefusalError } from './workspace-errors.ts';

export type WorkspaceConnections = Pick<
    ComputerConnections,
    'hasAttachment' | 'isOnline' | 'taskWorkspaces'
>;

type Kind = TaskWorkspaceOperation['kind'];
type WorkspaceQuestion<Asked extends Kind> = Omit<
    Extract<TaskWorkspaceOperation, { kind: Asked }>,
    'agentId'
>;

export function workspaceStanding(connections: WorkspaceConnections, computerId: string | null) {
    if (computerId === null || !connections.hasAttachment(computerId)) {
        return 'offline';
    }
    return connections.isOnline(computerId) ? 'online' : 'outdated';
}

export async function askWorkspace<Asked extends Kind>(
    connections: WorkspaceConnections,
    access: WorkspaceAccess,
    question: WorkspaceQuestion<Asked> & { kind: Asked }
) {
    const { agentId, computerId, computerName } = access;
    if (agentId === null) {
        throw new TaskWorkspaceRefusalError('missing', 'This Task has no workspace yet.');
    }
    const standing = workspaceStanding(connections, computerId);
    if (computerId === null || standing !== 'online') {
        throw new TaskWorkspaceRefusalError(
            'unavailable',
            standing === 'outdated'
                ? `${computerName} needs an up-to-date Haus Computer. Update it and try again.`
                : `${computerName} is offline. It must be online to reach this Task's folder.`
        );
    }
    const operation = { ...question, agentId } as TaskWorkspaceOperation;
    const answer = await connections.taskWorkspaces
        .request(computerId, operation)
        .catch((cause: unknown) => {
            throw cause instanceof ComputerUnavailableError
                ? new TaskWorkspaceRefusalError(
                      'unavailable',
                      `${computerName} did not answer. It must be online with an up-to-date Haus Computer.`
                  )
                : cause;
        });
    if (answer.kind === 'failed') {
        throw new TaskWorkspaceRefusalError('failed', answer.error);
    }
    if (answer.kind !== question.kind) {
        throw new Error(
            `${computerName} answered a ${question.kind} request with a ${answer.kind} answer.`
        );
    }
    return answer as Extract<TaskWorkspaceAnswer, { kind: Asked }>;
}
