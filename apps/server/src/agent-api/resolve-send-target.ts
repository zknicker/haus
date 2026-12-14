import { and, eq } from 'drizzle-orm';
import { requireChatWritable } from '../chats/chat-access.ts';
import { requireAgentPostsInLane } from '../chats/chat-lane.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable, tasksTable } from '../postgres/schema.ts';
import { AgentTargetError, resolveAgentTarget } from './resolve-target.ts';

export async function resolveAgentSendTarget(
    db: HausDatabase,
    runner: ResolvedRunner,
    target: string
) {
    const chatId = await resolveAgentTarget(db, runner, target);
    const [chat] = await db
        .select({
            captainAgentId: chatsTable.captainAgentId,
            kind: chatsTable.kind,
            taskAgentId: tasksTable.agentId,
        })
        .from(chatsTable)
        .leftJoin(
            tasksTable,
            and(eq(tasksTable.serverId, chatsTable.serverId), eq(tasksTable.chatId, chatsTable.id))
        )
        .where(and(eq(chatsTable.serverId, runner.serverId), eq(chatsTable.id, chatId)))
        .limit(1);
    const [sender] = await db
        .select({ kind: agentsTable.kind })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, runner.serverId), eq(agentsTable.id, runner.agentId)))
        .limit(1);
    if (!(chat && sender)) {
        throw new AgentTargetError();
    }
    if (chat.kind === 'captain' && chat.captainAgentId !== runner.agentId) {
        throw new AgentTargetError(
            'Only that Captain posts in its chat. Reach it with an @mention in #all or in your shared Project.'
        );
    }
    if (chat.kind === 'task' && chat.taskAgentId !== runner.agentId) {
        throw new AgentTargetError(
            `Only that Task posts in its own chat. Its starter messages it with haus task send <id>.`
        );
    }
    if (sender.kind === 'task' && chat.kind !== 'task') {
        throw new AgentTargetError('A Task posts only in its own chat.');
    }
    await requireChatWritable(db, { chatId, serverId: runner.serverId });
    await requireAgentPostsInLane(db, {
        agentId: runner.agentId,
        chatId,
        serverId: runner.serverId,
    });
    return chatId;
}
