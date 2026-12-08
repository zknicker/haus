import type { ReminderHistoryEntry } from '@haus/api';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    chatMessagesTable,
    messageCausesTable,
    reminderFiresTable,
    remindersTable,
} from '../postgres/schema.ts';
import type { HausUser } from '../users/haus-user.ts';
import { requireReminderOperator } from './operator-reminders.ts';

export async function listOperatorReminderHistory(
    db: HausDatabase,
    member: HausUser | null,
    input: { agentId: string; limit: number; serverId: string }
): Promise<ReminderHistoryEntry[]> {
    await requireReminderOperator(db, member, input.serverId);
    const earliestAnswer = db
        .select({
            chatId: chatMessagesTable.chatId,
            messageId: chatMessagesTable.id,
        })
        .from(messageCausesTable)
        .innerJoin(
            chatMessagesTable,
            and(
                eq(chatMessagesTable.serverId, messageCausesTable.serverId),
                eq(chatMessagesTable.id, messageCausesTable.messageId)
            )
        )
        .where(
            and(
                eq(messageCausesTable.serverId, reminderFiresTable.serverId),
                eq(messageCausesTable.reminderFireId, reminderFiresTable.id)
            )
        )
        .orderBy(asc(chatMessagesTable.createdAt), asc(chatMessagesTable.id))
        .limit(1)
        .as('earliest_answer');
    const rows = await db
        .select({
            answerChatId: earliestAnswer.chatId,
            answerMessageId: earliestAnswer.messageId,
            durationMs: reminderFiresTable.durationMs,
            fireId: reminderFiresTable.id,
            firedAt: reminderFiresTable.firedAt,
            hasScript: reminderFiresTable.hasScript,
            outcome: reminderFiresTable.outcome,
            reminderId: reminderFiresTable.reminderId,
            repeat: remindersTable.repeat,
            scheduledFor: reminderFiresTable.scheduledFor,
            scriptExitCode: reminderFiresTable.scriptExitCode,
            scriptTimedOut: reminderFiresTable.scriptTimedOut,
            title: remindersTable.title,
        })
        .from(reminderFiresTable)
        .innerJoin(
            remindersTable,
            and(
                eq(remindersTable.serverId, reminderFiresTable.serverId),
                eq(remindersTable.id, reminderFiresTable.reminderId)
            )
        )
        .leftJoinLateral(earliestAnswer, sql`true`)
        .where(
            and(
                eq(reminderFiresTable.serverId, input.serverId),
                eq(remindersTable.ownerAgentId, input.agentId)
            )
        )
        .orderBy(desc(reminderFiresTable.firedAt), desc(reminderFiresTable.id))
        .limit(input.limit);
    return rows.map((row) => ({
        answer:
            row.answerMessageId && row.answerChatId
                ? { chatId: row.answerChatId, messageId: row.answerMessageId }
                : null,
        fireId: row.fireId,
        firedAt: row.firedAt.toISOString(),
        reminderId: row.reminderId,
        repeat: row.repeat,
        scheduledFor: row.scheduledFor.toISOString(),
        script: row.hasScript
            ? {
                  durationMs: row.durationMs,
                  exitCode: row.scriptExitCode,
                  outcome: row.outcome ?? 'not_reported',
                  timedOut: row.scriptTimedOut,
              }
            : null,
        title: row.title,
    }));
}
