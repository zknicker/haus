import type { MessageBody } from '@haus/api';
import { readDecisionBodiesForMessages } from '../decisions/decision-shape.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { readCreatedAgentsForMessages } from '../server-agents/agent-created-shape.ts';

export async function readMessageBodies(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    messageIds: string[]
): Promise<Map<string, MessageBody>> {
    const createdAgents = await readCreatedAgentsForMessages(db, serverId, messageIds);
    const bodies = await readDecisionBodiesForMessages(db, serverId, messageIds);
    for (const [messageId, agent] of createdAgents) {
        bodies.set(messageId, { agent, kind: 'agent-created' });
    }
    return bodies;
}
