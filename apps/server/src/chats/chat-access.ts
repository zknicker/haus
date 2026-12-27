import { and, eq, isNull } from 'drizzle-orm';
import { isChannelMember } from '../channels/channel-members.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import {
    chatProjectJoin,
    chatProjectsTable,
    chatTaskJoin,
    chatTasksTable,
} from '../tasks/task-chat-project.ts';
import type { HausUser } from '../users/haus-user.ts';
import { PersonOutsideChannelError } from './chat-lane-errors.ts';
import { visibleChats } from './chat-visibility.ts';

type ChatReader = Pick<HausDatabase, 'select'>;

export class ChatNotFoundError extends Error {
    constructor() {
        super('No Chat exists in this Server with that id.');
        this.name = 'ChatNotFoundError';
    }
}

export class ChatAccessDeniedError extends Error {
    constructor() {
        super('You are not a participant in this Chat.');
        this.name = 'ChatAccessDeniedError';
    }
}

export class ChatArchivedError extends Error {
    constructor() {
        super('This Project is archived. Restore it before adding new work.');
        this.name = 'ChatArchivedError';
    }
}

export interface AccessibleChat {
    archivedAt: Date | null;
    captainAgentId: string | null;
    dmMemberOneStint: number | null;
    dmMemberOneUserId: string | null;
    dmMemberTwoStint: number | null;
    dmMemberTwoUserId: string | null;
    id: string;
    kind: 'captain' | 'channel' | 'dm' | 'task';
    lastMessageSequence: number;
    name: string | null;
    serverId: string;
    taskProjectArchivedAt: Date | null;
    taskProjectId: string | null;
}

export async function requireChatAccess(
    db: ChatReader,
    member: HausUser | null,
    input: { chatId: string; serverId: string }
) {
    await requireServerMembership(db, member, input.serverId);

    if (!member) {
        throw new ChatAccessDeniedError();
    }

    const accessibleChat = await findChatAccess(db, member.id, input);

    if (accessibleChat) {
        return accessibleChat;
    }

    const [existingChat] = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .limit(1);

    if (!existingChat) {
        throw new ChatNotFoundError();
    }

    throw new ChatAccessDeniedError();
}

export async function requireChatWriteAccess(
    db: ChatReader,
    member: HausUser | null,
    input: { chatId: string; serverId: string }
) {
    const chat = await requireDecisionAnswerAccess(db, member, input);
    if (member && chat.kind === 'channel') {
        await requireJoined(db, chat, member.id);
    }
    return chat;
}

export async function requireDecisionAnswerAccess(
    db: ChatReader,
    member: HausUser | null,
    input: { chatId: string; serverId: string }
) {
    const chat = await requireChatAccess(db, member, input);
    assertChatWritable(chat);
    return chat;
}

export async function requireChatWritable(
    db: ChatReader,
    input: { chatId: string; serverId: string }
) {
    const [chat] = await db
        .select({
            taskProjectArchivedAt: chatProjectsTable.archivedAt,
            taskProjectDeletedAt: chatProjectsTable.deletedAt,
        })
        .from(chatsTable)
        .leftJoin(...chatTaskJoin)
        .leftJoin(...chatProjectJoin)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.id, input.chatId),
                isNull(chatsTable.deletedAt)
            )
        )
        .limit(1);
    if (!chat || chat.taskProjectDeletedAt) {
        throw new ChatNotFoundError();
    }
    assertChatWritable(chat);
}

export async function findChatAccess(
    db: ChatReader,
    userId: string,
    input: { chatId: string; serverId: string }
) {
    const [chat] = await db
        .select({
            archivedAt: chatsTable.archivedAt,
            captainAgentId: chatsTable.captainAgentId,
            dmMemberOneStint: chatsTable.dmMemberOneStint,
            dmMemberOneUserId: chatsTable.dmMemberOneUserId,
            dmMemberTwoStint: chatsTable.dmMemberTwoStint,
            dmMemberTwoUserId: chatsTable.dmMemberTwoUserId,
            id: chatsTable.id,
            kind: chatsTable.kind,
            lastMessageSequence: chatsTable.lastMessageSequence,
            name: chatsTable.name,
            serverId: chatsTable.serverId,
            taskProjectArchivedAt: chatProjectsTable.archivedAt,
            taskProjectId: chatTasksTable.projectId,
        })
        .from(chatsTable)
        .leftJoin(...chatTaskJoin)
        .leftJoin(...chatProjectJoin)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.id, input.chatId),
                isNull(chatsTable.deletedAt),
                visibleChats(userId)
            )
        )
        .limit(1);

    return chat
        ? {
              archivedAt: chat.archivedAt,
              captainAgentId: chat.captainAgentId,
              dmMemberOneStint: chat.dmMemberOneStint,
              dmMemberOneUserId: chat.dmMemberOneUserId,
              dmMemberTwoStint: chat.dmMemberTwoStint,
              dmMemberTwoUserId: chat.dmMemberTwoUserId,
              id: chat.id,
              kind: chat.kind,
              lastMessageSequence: chat.lastMessageSequence,
              name: chat.name,
              serverId: chat.serverId,
              taskProjectArchivedAt: chat.taskProjectArchivedAt,
              taskProjectId: chat.taskProjectId,
          }
        : null;
}

async function requireJoined(db: ChatReader, chat: AccessibleChat, userId: string) {
    if (await isChannelMember(db, { chatId: chat.id, serverId: chat.serverId, userId })) {
        return;
    }
    if (!chat.name) {
        throw new Error(`Channel ${chat.id} has no name.`);
    }
    throw new PersonOutsideChannelError(chat.name);
}

function assertChatWritable(chat: { taskProjectArchivedAt: Date | null }) {
    if (chat.taskProjectArchivedAt) {
        throw new ChatArchivedError();
    }
}
