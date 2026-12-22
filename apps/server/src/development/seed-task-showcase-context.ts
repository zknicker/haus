import type { AgentContextSnapshot } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentContextSnapshotsTable, agentsTable } from '../postgres/schema.ts';

const standing = [
    { id: 'system-prompt', tokens: 9400 },
    { id: 'tools', tokens: 14_200 },
    { id: 'skills', tokens: 2600 },
    { id: 'memory', tokens: 5800 },
] as const;

export async function seedShowcaseContext(
    tx: HausDatabase,
    agent: { agentId: string; modelId: string; serverId: string },
    conversationTokens: number,
    now: number
) {
    const [session] = await tx
        .select({ generation: agentsTable.sessionGeneration })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, agent.serverId), eq(agentsTable.id, agent.agentId)))
        .limit(1);
    if (!session) {
        throw new Error(`The Task showcase found no session for ${agent.agentId}.`);
    }
    const sections: AgentContextSnapshot['sections'] = [
        ...standing,
        { id: 'conversation', tokens: conversationTokens },
    ];
    const measuredAt = new Date(now);
    await tx
        .insert(agentContextSnapshotsTable)
        .values({
            agentId: agent.agentId,
            measuredAt,
            runId: `run_dev_context_${agent.agentId}`,
            serverId: agent.serverId,
            sessionGeneration: session.generation,
            snapshot: {
                agentId: agent.agentId,
                compactAtTokens: 244_000,
                contextWindow: 272_000,
                measuredAt: measuredAt.toISOString(),
                modelId: agent.modelId,
                sections,
                sessionGeneration: session.generation,
                source: 'measured',
                usedTokens: sections.reduce((total, section) => total + section.tokens, 0),
            },
        })
        .onConflictDoNothing();
}
