import { and, eq, isNull } from 'drizzle-orm';
import { listOpenAsks } from '../agent-delivery/asked-in.ts';
import { MessageCauseError } from '../automations/message-cause.ts';
import { InvalidInlineReplyError } from '../chats/reply-context.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable } from '../postgres/schema.ts';
import { findAgentMessage } from './message-read.ts';
import { AgentTargetError, formatCaptainTarget } from './resolve-target.ts';

export async function linkAnsweredMessage<
    Input extends { cause?: string; from?: string; replyToMessageId?: string },
>(db: HausDatabase, runner: ResolvedRunner, chatId: string, input: Input) {
    if (!input.replyToMessageId) {
        return input;
    }
    const [destination] = await db
        .select({ captainAgentId: chatsTable.captainAgentId })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, runner.serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    if (!destination?.captainAgentId) {
        return input;
    }
    const answered = await findAgentMessage(db, runner, input.replyToMessageId);
    if (destination.captainAgentId === runner.agentId) {
        await requireAnswerReachesAuthor(db, runner, answered);
        return input;
    }
    if (answered.authorAgentId !== destination.captainAgentId) {
        throw new InvalidInlineReplyError(
            "In another Captain's chat, --reply-to takes a message that Captain sent you."
        );
    }
    if (input.from) {
        throw new MessageCauseError(
            'Use --reply-to or --from in another Captain’s chat, not both.'
        );
    }
    if (input.cause) {
        return { ...input, replyToMessageId: undefined };
    }
    const [waiting] = await listOpenAsks(db, { ...runner, messageIds: [answered.id] });
    return {
        ...input,
        from: waiting?.asked_message_id ?? answered.id,
        replyToMessageId: undefined,
    };
}

async function requireAnswerReachesAuthor(
    db: HausDatabase,
    runner: ResolvedRunner,
    answered: { authorAgentId: string | null }
) {
    if (!answered.authorAgentId || answered.authorAgentId === runner.agentId) {
        return;
    }
    const [author] = await db
        .select({ handle: agentsTable.handle })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, runner.serverId),
                eq(agentsTable.id, answered.authorAgentId),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    if (author) {
        throw new AgentTargetError(
            `@${author.handle} doesn't see replies in this chat. Answer in ${formatCaptainTarget(author.handle)}.`
        );
    }
}
