import type { AgentTokenUsage } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentRunTriggersTable, reminderFiresTable } from '../postgres/schema.ts';

export async function recordReminderWakeUsage(
    db: HausDatabase,
    run: { agentId: string; runId: string; serverId: string },
    tokenUsage: AgentTokenUsage | null
): Promise<void> {
    if (!tokenUsage) {
        return;
    }
    const [trigger] = await db
        .select({ fireId: agentRunTriggersTable.workId })
        .from(agentRunTriggersTable)
        .where(
            and(
                eq(agentRunTriggersTable.serverId, run.serverId),
                eq(agentRunTriggersTable.agentId, run.agentId),
                eq(agentRunTriggersTable.runId, run.runId),
                eq(agentRunTriggersTable.source, 'reminder')
            )
        )
        .limit(1);
    if (!trigger) {
        return;
    }
    await db
        .update(reminderFiresTable)
        .set({ wakeTotalTokens: tokenUsage.totalTokens })
        .where(
            and(
                eq(reminderFiresTable.serverId, run.serverId),
                eq(reminderFiresTable.id, trigger.fireId)
            )
        );
}
