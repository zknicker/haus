import { and, eq } from 'drizzle-orm';
import { requireChatWritable } from '../chats/chat-access.ts';
import { requireAgentPostsInLane } from '../chats/chat-lane.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable, tasksTable } from '../postgres/schema.ts';
import {
    AgentTargetError,
    captainTargetPrefix,
    resolveAgentTarget,
    resolveCaptainTarget,
} from './resolve-target.ts';

export async function resolveAgentSendTarget(
    db: HausDatabase,
    runner: ResolvedRunner,
    target: string
) {
    return await requireAgentPosts(db, runner, await resolveAgentTarget(db, runner, target));
}

/** Like a send target, and any Captain's chat too: messages are how Captains reach each other. */
export async function resolveAgentMessageTarget(
    db: HausDatabase,
    runner: ResolvedRunner,
    target: string
) {
    if (!target.startsWith(captainTargetPrefix)) {
        return await resolveAgentSendTarget(db, runner, target);
    }
    const { chatId } = await resolveCaptainTarget(db, runner.serverId, target);
    return await requireAgentPosts(db, runner, chatId);
}

async function requireAgentPosts(db: HausDatabase, runner: ResolvedRunner, chatId: string) {
    const [chat] = await db
        .select({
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
    if (chat.kind === 'task' && chat.taskAgentId !== runner.agentId) {
        throw new AgentTargetError(
            'Only that Task posts in its own chat. Its Captain, its parent Task or a Captain @mentioned there answers with haus task send <id>.'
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
