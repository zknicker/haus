import type { TaskActor } from '@haus/api';
import { and, eq, isNull, sql } from 'drizzle-orm';
import { listHearers, listHearingCandidates } from '../agent-delivery/hearing.ts';
import { openAgentChatRead } from '../agent-reads/agent-chat-reads.ts';
import { visibleChats } from '../chats/chat-visibility.ts';
import { mentionedAgentIds } from '../chats/reply-subscriptions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentTaskFollowsTable,
    chatMessagesTable,
    chatsTable,
    serverMembershipsTable,
    taskFollowsTable,
} from '../postgres/schema.ts';

type Writer = Pick<HausDatabase, 'execute' | 'insert' | 'select'>;

export async function followTask(
    tx: Writer,
    input: { actor: TaskActor; chatId: string; serverId: string }
): Promise<void> {
    if (input.actor.kind === 'agent') {
        await followTaskAsAgent(tx, { ...input, agentId: input.actor.agentId });
        return;
    }
    await setUserTaskFollow(tx, { ...input, followed: true, userId: input.actor.userId });
}

export async function setUserTaskFollow(
    tx: Pick<HausDatabase, 'insert'>,
    input: { chatId: string; followed: boolean; serverId: string; userId: string }
): Promise<void> {
    await tx
        .insert(taskFollowsTable)
        .values({
            followed: input.followed,
            serverId: input.serverId,
            taskChatId: input.chatId,
            taskChatKind: 'task',
            userId: input.userId,
        })
        .onConflictDoUpdate({
            set: { followed: input.followed, updatedAt: sql`now()` },
            target: [
                taskFollowsTable.serverId,
                taskFollowsTable.taskChatId,
                taskFollowsTable.userId,
            ],
        });
}

export async function seedTaskFollowers(
    tx: Writer,
    input: {
        chatId: string;
        origin: { chatId: string; messageId: string } | null;
        projectId: string;
        serverId: string;
        starter: TaskActor | null;
    }
): Promise<void> {
    const origin = input.origin
        ? await readOrigin(tx, { ...input.origin, serverId: input.serverId })
        : null;
    const scope = { chatId: input.chatId, serverId: input.serverId };
    const { starter } = input;
    const users = new Set([
        ...(origin?.authorUserId ? [origin.authorUserId] : []),
        ...(origin?.mentionedUserIds ?? []),
        ...(starter?.kind === 'user' ? [starter.userId] : []),
    ]);
    for (const userId of users) {
        const visible = await canSeeChannel(tx, {
            channelId: input.projectId,
            serverId: input.serverId,
            userId,
        });
        if (visible) {
            await setUserTaskFollow(tx, { ...scope, followed: true, userId });
        }
    }
    const captains = await listHearingCandidates(tx, input.serverId);
    const members = await listHearers(tx, {
        projectId: input.projectId,
        serverId: input.serverId,
    });
    const memberIds = new Set(members.map((agent) => agent.id));
    const outsiders = new Set(
        captains.filter((agent) => !memberIds.has(agent.id)).map((agent) => agent.id)
    );
    const agents = new Set(
        [
            ...(origin?.authorAgentId ? [origin.authorAgentId] : []),
            ...(origin ? mentionedAgentIds(origin.content, members) : []),
            ...(starter?.kind === 'agent' ? [starter.agentId] : []),
        ].filter((agentId) => !outsiders.has(agentId))
    );
    for (const agentId of agents) {
        await followTaskAsAgent(tx, { ...scope, agentId });
    }
}

export async function followTaskMentions(
    tx: Writer,
    input: { chatId: string; mentionedUserIds: readonly string[]; serverId: string }
): Promise<void> {
    const [chat] = await tx
        .select({ parentChatId: chatsTable.parentChatId })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .limit(1);
    if (!chat?.parentChatId) {
        return;
    }
    for (const userId of input.mentionedUserIds) {
        const visible = await canSeeChannel(tx, {
            channelId: chat.parentChatId,
            serverId: input.serverId,
            userId,
        });
        if (visible) {
            await setUserTaskFollow(tx, { ...input, followed: true, userId });
        }
    }
}

async function followTaskAsAgent(
    tx: Writer,
    input: { agentId: string; chatId: string; serverId: string }
): Promise<void> {
    await tx
        .insert(agentTaskFollowsTable)
        .values({
            agentId: input.agentId,
            followed: true,
            serverId: input.serverId,
            taskChatId: input.chatId,
            taskChatKind: 'task',
            updatedAt: new Date(),
        })
        .onConflictDoUpdate({
            set: { followed: true, updatedAt: new Date() },
            target: [
                agentTaskFollowsTable.serverId,
                agentTaskFollowsTable.agentId,
                agentTaskFollowsTable.taskChatId,
            ],
        });
    await openAgentChatRead(tx, input);
}

async function readOrigin(
    db: Pick<HausDatabase, 'select'>,
    input: { chatId: string; messageId: string; serverId: string }
) {
    const [origin] = await db
        .select({
            authorAgentId: chatMessagesTable.authorAgentId,
            authorUserId: chatMessagesTable.authorUserId,
            content: chatMessagesTable.content,
            mentionedUserIds: chatMessagesTable.mentionedUserIds,
        })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, input.serverId),
                eq(chatMessagesTable.chatId, input.chatId),
                eq(chatMessagesTable.id, input.messageId)
            )
        )
        .limit(1);
    if (!origin) {
        throw new Error(`Origin Message ${input.messageId} disappeared mid-start.`);
    }
    return origin;
}

async function canSeeChannel(
    db: Pick<HausDatabase, 'select'>,
    input: { channelId: string; serverId: string; userId: string }
): Promise<boolean> {
    const [row] = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .innerJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, chatsTable.serverId),
                eq(serverMembershipsTable.userId, input.userId),
                isNull(serverMembershipsTable.revokedAt)
            )
        )
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.id, input.channelId),
                visibleChats(input.userId)
            )
        )
        .limit(1);
    return row !== undefined;
}
