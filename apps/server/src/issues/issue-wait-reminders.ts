import type { IssueActor } from '@haus/api';
import { and, desc, eq, isNull, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import {
    agentInboxTable,
    agentsTable,
    chatMessagesTable,
    chatsTable,
    decisionsTable,
    reminderAgentAttentionTable,
    reminderFiresTable,
    remindersTable,
    tasksTable,
} from '../postgres/schema.ts';
import { readIssue } from './issue-read.ts';

export const issueWaitWakePrefix = 'issue-wait-resolved:';
export type IssueWaitDb = Pick<HausDatabase, 'delete' | 'select' | 'update'>;
export type IssueWaitWriter = IssueWaitDb & Pick<HausDatabase, 'insert'>;

export async function createIssueWaitReminder(
    db: IssueWaitWriter,
    input: {
        decisionId?: string | null;
        issue: Awaited<ReturnType<typeof readIssue>>;
        nextCheckAt: Date;
        owner: IssueActor;
        reason: string;
        serverId: string;
    }
) {
    const anchor = input.decisionId
        ? await readDecisionAnchor(db, input.serverId, input.decisionId)
        : await readWaitReminderAnchor(db, input.serverId, input.owner);
    if (!anchor) {
        return null;
    }
    const id = createOpaqueId('rem');
    const now = new Date();
    await db.insert(remindersTable).values({
        anchorChatId: anchor.chatId,
        anchorMessageId: anchor.messageId,
        createdAt: now,
        description: input.reason.slice(0, 300),
        failAfter: null,
        fireAt: input.nextCheckAt,
        id,
        ownerAgentId: anchor.agentId,
        repeat: null,
        script: null,
        serverId: input.serverId,
        status: 'scheduled',
        timezone: anchor.timezone,
        title: `${input.issue.code} wait review`,
        updatedAt: now,
        wakeOnChange: false,
    });
    return id;
}

export async function cancelIssueWaitReminder(
    db: IssueWaitDb,
    serverId: string,
    reminderId: string
) {
    await db
        .update(remindersTable)
        .set({
            status: 'canceled',
            updatedAt: new Date(),
            version: sql`${remindersTable.version} + 1`,
        })
        .where(
            and(
                eq(remindersTable.serverId, serverId),
                eq(remindersTable.id, reminderId),
                eq(remindersTable.status, 'scheduled')
            )
        );
    await db.delete(agentInboxTable).where(
        and(
            eq(agentInboxTable.serverId, serverId),
            eq(agentInboxTable.source, 'reminder'),
            eq(agentInboxTable.state, 'queued'),
            isNull(agentInboxTable.runId),
            sql`${agentInboxTable.dedupeKey} in (
                select ${reminderFiresTable.id}
                from ${reminderFiresTable}
                where ${reminderFiresTable.serverId} = ${serverId}
                  and ${reminderFiresTable.reminderId} = ${reminderId}
            )`
        )
    );
    await db
        .delete(reminderAgentAttentionTable)
        .where(
            and(
                eq(reminderAgentAttentionTable.serverId, serverId),
                eq(reminderAgentAttentionTable.reminderId, reminderId)
            )
        );
}

async function readDecisionAnchor(db: IssueWaitDb, serverId: string, decisionId: string) {
    const [anchor] = await db
        .select({
            agentId: agentsTable.id,
            chatId: decisionsTable.chatId,
            messageId: decisionsTable.messageId,
            timezone: agentsTable.homeTimezone,
        })
        .from(decisionsTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.id, decisionsTable.askerAgentId),
                eq(agentsTable.serverId, decisionsTable.serverId),
                isNull(agentsTable.retiredAt)
            )
        )
        .where(
            and(
                eq(decisionsTable.serverId, serverId),
                eq(decisionsTable.id, decisionId),
                eq(decisionsTable.status, 'open')
            )
        )
        .limit(1);
    return anchor;
}

async function readWaitReminderAnchor(db: IssueWaitDb, serverId: string, owner: IssueActor) {
    let agentId: string | null = null;
    let chatId: string | null = null;
    if (owner.kind === 'captain') {
        agentId = owner.agentId;
        const [chat] = await db
            .select({ id: chatsTable.id })
            .from(chatsTable)
            .where(
                and(
                    eq(chatsTable.serverId, serverId),
                    eq(chatsTable.kind, 'captain'),
                    eq(chatsTable.captainAgentId, owner.agentId),
                    isNull(chatsTable.deletedAt),
                    isNull(chatsTable.archivedAt)
                )
            )
            .limit(1);
        chatId = chat?.id ?? null;
    } else if (owner.kind === 'task') {
        const [task] = await db
            .select({ agentId: tasksTable.agentId, chatId: tasksTable.chatId })
            .from(tasksTable)
            .where(
                and(
                    eq(tasksTable.serverId, serverId),
                    eq(tasksTable.id, owner.taskId),
                    isNull(tasksTable.archivedAt)
                )
            )
            .limit(1);
        agentId = task?.agentId ?? null;
        chatId = task?.chatId ?? null;
    }
    if (!(agentId && chatId)) {
        return null;
    }
    const [agent] = await db
        .select({ homeTimezone: agentsTable.homeTimezone })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                eq(agentsTable.id, agentId),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    const [message] = await db
        .select({ id: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(and(eq(chatMessagesTable.serverId, serverId), eq(chatMessagesTable.chatId, chatId)))
        .orderBy(desc(chatMessagesTable.sequence), desc(chatMessagesTable.id))
        .limit(1);
    return agent && message
        ? { agentId, chatId, messageId: message.id, timezone: agent.homeTimezone }
        : null;
}
