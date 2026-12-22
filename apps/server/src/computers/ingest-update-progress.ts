import { computerUpdateProgressFrameSchema } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { computerUpdatedTopic } from '../realtime/topics.ts';
import type { ComputerConnections } from './connections.ts';
import { reportComputerUpdateProgress } from './service.ts';

export async function ingestUpdateProgress(
    db: HausDatabase,
    connections: Pick<ComputerConnections, 'setUpdatePhase'>,
    input: { computerId: string; frame: unknown; serverId: string }
) {
    const { computerId, serverId } = input;
    const parsed = computerUpdateProgressFrameSchema.safeParse(input.frame);
    if (!parsed.success) {
        return false;
    }
    const { update } = parsed.data;
    // WARNING: closing admission comes before the write. The Computer installs once it has been quiet for a moment, and work sent while the write waits would be killed.
    if (update.phase !== 'idle') {
        connections.setUpdatePhase(computerId, update.phase);
    }
    if (await reportComputerUpdateProgress(db, computerId, update)) {
        computerUpdatedTopic.announce({ computerId, serverId });
    }
    return true;
}
