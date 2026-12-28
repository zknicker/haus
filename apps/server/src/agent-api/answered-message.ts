import { and, eq } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable } from '../postgres/schema.ts';
import { findAgentMessage } from './message-read.ts';

/**
 * A Captain answers another Captain in the other's chat, where the message it answers is not. That
 * answer is linked to the message; every other reply is quoted in the chat they share.
 */
export async function linkAnsweredMessage<Input extends { from?: string; replyToMessageId?: string }>(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string,
    input: Input
) {
    if (!input.replyToMessageId) {
        return input;
    }
    const [destination] = await db
        .select({ captainAgentId: chatsTable.captainAgentId })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, runner.serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    if (!destination?.captainAgentId || destination.captainAgentId === runner.agentId) {
        return input;
    }
    const answered = await findAgentMessage(db, runner, input.replyToMessageId);
    return answered.authorAgentId === destination.captainAgentId
        ? { ...input, from: input.from ?? answered.id, replyToMessageId: undefined }
        : input;
}
