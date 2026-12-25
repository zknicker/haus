import { requireChatWriteAccess } from '../chats/chat-access.ts';
import { ComputerUnavailableError } from '../computers/computer-replies.ts';
import type { ComputerConnections } from '../computers/connections.ts';
import { readTaskComputer } from '../computers/task-computer.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { HausUser } from '../users/haus-user.ts';

export class DevServerStopError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'DevServerStopError';
    }
}

export async function stopDevServer(
    db: Pick<HausDatabase, 'select'>,
    connections: Pick<ComputerConnections, 'devServerStops'>,
    member: HausUser | null,
    { port, serverId, taskId }: { port: number; serverId: string; taskId: string }
) {
    const { agentId, chatId, computerId, computerName } = await readTaskComputer(db, member, {
        serverId,
        taskId,
    });
    await requireChatWriteAccess(db, member, { chatId, serverId });
    if (agentId === null || computerId === null) {
        throw new DevServerStopError(`Nothing is running on localhost:${port}.`);
    }
    const answer = await connections.devServerStops
        .request(computerId, { agentId, port })
        .catch((cause: unknown) => {
            throw cause instanceof ComputerUnavailableError
                ? new DevServerStopError(
                      `${computerName} is offline. It must be online to stop localhost:${port}.`
                  )
                : cause;
        });
    if (answer.kind === 'failed') {
        throw new DevServerStopError(answer.error);
    }
}
