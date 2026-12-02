import type { MessageBody } from '@haus/api';
import { readDecisionBodiesForMessages } from '../decisions/decision-shape.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { readCreatedAgentsForMessages } from '../server-agents/agent-created-shape.ts';

/**
 * Projects every typed Message body for one page of Messages. This is the one
 * place a Server record becomes a `Message.body`, so Chat history, Tasks,
 * search, and Claim rows all read the same projection.
 */
export async function readMessageBodies(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    messageIds: string[]
): Promise<Map<string, MessageBody>> {
    // Sequential: `db` may be the caller's transaction connection.
    const createdAgents = await readCreatedAgentsForMessages(db, serverId, messageIds);
    const bodies = await readDecisionBodiesForMessages(db, serverId, messageIds);
    for (const [messageId, agent] of createdAgents) {
        bodies.set(messageId, { agent, kind: 'agent-created' });
    }
    return bodies;
}
