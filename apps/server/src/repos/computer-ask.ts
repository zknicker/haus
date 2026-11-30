import type { RepoFolderAnswer, RepoFolderOperation } from '@haus/api';
import type { ComputerConnections } from '../computers/connections.ts';
import { RepoFolderComputerUnavailableError } from '../computers/repo-folder-replies.ts';
import { RepoFolderRefusalError } from './repo-errors.ts';

export type RepoConnections = Pick<ComputerConnections, 'isOnline' | 'repoFolders'>;

interface Device {
    computerId: string;
    name: string;
}

export async function askComputer<Kind extends RepoFolderOperation['kind']>(
    connections: RepoConnections,
    device: Device,
    operation: Extract<RepoFolderOperation, { kind: Kind }>
) {
    if (!connections.isOnline(device.computerId)) {
        throw new RepoFolderRefusalError(
            'offline',
            `${device.name} is offline. It must be online so Haus can read its folders; try again once it is.`
        );
    }
    const answer = await connections.repoFolders
        .request(device.computerId, operation)
        .catch((cause: unknown) => {
            throw cause instanceof RepoFolderComputerUnavailableError
                ? new RepoFolderRefusalError(
                      'offline',
                      `${device.name} did not answer. It must be online with an up-to-date Haus Computer; try again.`
                  )
                : cause;
        });
    if (answer.kind === 'failed') {
        throw new RepoFolderRefusalError('failed', answer.error);
    }
    if (answer.kind !== operation.kind) {
        throw new Error(
            `${device.name} answered a ${operation.kind} request with a ${answer.kind} answer.`
        );
    }
    return answer as Extract<RepoFolderAnswer, { kind: Kind }>;
}

export async function requireNoWorktrees(
    connections: RepoConnections,
    device: Device,
    path: string,
    action: string
) {
    const answer = await askComputer(connections, device, { kind: 'worktrees', path });
    if (answer.worktrees.length > 0) {
        throw new RepoFolderRefusalError(
            'in-use',
            `Haus still has worktrees of ${path} on ${device.name}: ${answer.worktrees.join(', ')}. ${action} once they are gone.`
        );
    }
}
