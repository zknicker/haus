import { and, eq, exists, ne } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, chatMessagesTable } from '../postgres/schema.ts';
import { enqueueInboxItem, ensureDeliveryState, queuedFor } from './store.ts';

export const greetingInboxSource = 'greeting';

export function greetingDedupeKey(agentId: string): string {
    return `greeting:${agentId}`;
}

export async function enqueueAgentGreeting(
    tx: HausDatabase,
    input: { agentId: string; allChannelId: string; serverId: string }
): Promise<void> {
    await ensureDeliveryState(tx, input);
    await enqueueInboxItem(tx, {
        agentId: input.agentId,
        chatId: input.allChannelId,
        content: 'Introduce yourself once in #all.',
        dedupeKey: greetingDedupeKey(input.agentId),
        serverId: input.serverId,
        source: greetingInboxSource,
    });
}

export function isGreetingRow(row: { source: string }): boolean {
    return row.source === greetingInboxSource;
}

export async function retireSpentGreeting(tx: HausDatabase, agentId: string): Promise<void> {
    await tx
        .update(agentInboxTable)
        .set({ seenAt: new Date(), state: 'seen' })
        .where(
            and(
                eq(agentInboxTable.agentId, agentId),
                eq(agentInboxTable.source, greetingInboxSource),
                ne(agentInboxTable.state, 'seen'),
                exists(
                    tx
                        .select({ id: chatMessagesTable.id })
                        .from(chatMessagesTable)
                        .where(
                            and(
                                eq(chatMessagesTable.serverId, agentInboxTable.serverId),
                                eq(chatMessagesTable.chatId, agentInboxTable.chatId),
                                eq(chatMessagesTable.authorAgentId, agentId)
                            )
                        )
                )
            )
        );
}

export async function attachQueuedGreeting(
    tx: HausDatabase,
    input: { agentId: string; runId: string }
): Promise<boolean> {
    const attached = await tx
        .update(agentInboxTable)
        .set({ runId: input.runId, state: 'accepted' })
        .where(and(queuedFor(input.agentId), eq(agentInboxTable.source, greetingInboxSource)))
        .returning({ id: agentInboxTable.id });
    return attached.length > 0;
}
