import { and, eq } from 'drizzle-orm';
import { forgePilotAgentId } from '../issues/forge-pilot-config.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { chatMessagesTable, chatsTable, decisionsTable } from '../postgres/schema.ts';

const waitDecisionId = 'dcs_forgewait0000000';

export async function ensureForgeWaitDecision(
    tx: HausDatabase,
    input: { serverId: string; userId: string }
) {
    const [existing] = await tx
        .select({ id: decisionsTable.id, status: decisionsTable.status })
        .from(decisionsTable)
        .where(
            and(eq(decisionsTable.serverId, input.serverId), eq(decisionsTable.id, waitDecisionId))
        )
        .limit(1);
    if (existing) {
        return existing.status === 'open' ? existing.id : null;
    }
    const [chat] = await tx
        .select({ id: chatsTable.id, lastMessageSequence: chatsTable.lastMessageSequence })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.kind, 'captain'),
                eq(chatsTable.captainAgentId, forgePilotAgentId)
            )
        )
        .limit(1);
    if (!chat) {
        throw new Error('The Forge Captain chat was not seeded.');
    }
    const messageId = createOpaqueId('msg');
    const now = new Date();
    const sequence = chat.lastMessageSequence + 1;
    await tx
        .update(chatsTable)
        .set({ lastActivityAt: now, lastMessageSequence: sequence })
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, chat.id)));
    await tx.insert(chatMessagesTable).values({
        authorAgentId: forgePilotAgentId,
        bodyKind: 'decision',
        chatId: chat.id,
        content:
            'Should I reset the connector?\nThe recurring disconnect may need a hosted connector reset.',
        id: messageId,
        mentionedUserIds: [],
        nonce: 'dev-forge-pilot-decision',
        replyRootMessageId: messageId,
        sequence,
        serverId: input.serverId,
    });
    await tx.insert(decisionsTable).values({
        addresseeUserId: input.userId,
        askerAgentId: forgePilotAgentId,
        chatId: chat.id,
        evidence: 'The recurring disconnect may need a hosted connector reset.',
        id: waitDecisionId,
        messageId,
        options: ['Reset the connector', 'Keep investigating'],
        question: 'Should I reset the connector?',
        recommendedIndex: 0,
        serverId: input.serverId,
    });
    return waitDecisionId;
}
