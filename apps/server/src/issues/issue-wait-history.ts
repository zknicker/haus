import { getTableColumns, sql } from 'drizzle-orm';
import { issueEventsTable, issueWaitsTable } from '../postgres/schema.ts';
import type { IssueWaitWriter } from './issue-wait-reminders.ts';

export const waitHistoryColumns = {
    ...getTableColumns(issueWaitsTable),
    preciseStart: sql<string>`${issueWaitsTable.updatedAt}::text`,
};

export async function archiveIssueWait(
    db: IssueWaitWriter,
    wait: typeof issueWaitsTable.$inferSelect & { preciseStart: string },
    answerMessageId?: string
) {
    if (!wait.reminderId) {
        return;
    }
    await db.insert(issueEventsTable).values({
        actorAgentId: wait.ownerAgentId,
        actorTaskId: wait.ownerTaskId,
        actorUserId: wait.ownerUserId,
        change: {
            answerMessageId: answerMessageId ?? null,
            kind: 'wait_started',
            nextCheckAt: wait.nextCheckAt.toISOString(),
            reason: wait.reason,
            reminderId: wait.reminderId,
        },
        createdAt: sql`${wait.preciseStart}::timestamptz`,
        id: 'wait:' + wait.reminderId,
        issueId: wait.issueId,
        kind: 'wait_started',
        serverId: wait.serverId,
    });
}
