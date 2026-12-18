import { sql } from 'drizzle-orm';
import {
    check,
    foreignKey,
    index,
    pgTable,
    primaryKey,
    text,
    timestamp,
} from 'drizzle-orm/pg-core';
import { agentsTable } from './agents-chats-messages.ts';
import { decisionsTable } from './decisions.ts';
import { issuesTable } from './issues.ts';
import { remindersTable } from './reminders.ts';
import { serverMembershipsTable } from './server-memberships.ts';
import { tasksTable } from './tasks.ts';

export const issueWaitsTable = pgTable(
    'issue_waits',
    {
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        decisionId: text('decision_id'),
        dependencyIssueId: text('dependency_issue_id'),
        issueId: text('issue_id').notNull(),
        nextCheckAt: timestamp('next_check_at', { withTimezone: true }).notNull(),
        ownerAgentId: text('owner_agent_id'),
        ownerTaskId: text('owner_task_id'),
        ownerUserId: text('owner_user_id'),
        reminderId: text('reminder_id'),
        reason: text('reason').notNull(),
        serverId: text('server_id').notNull(),
        updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        primaryKey({ columns: [table.serverId, table.issueId] }),
        foreignKey({
            columns: [table.serverId, table.issueId],
            foreignColumns: [issuesTable.serverId, issuesTable.id],
            name: 'issue_waits_issue_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.decisionId],
            foreignColumns: [decisionsTable.serverId, decisionsTable.id],
            name: 'issue_waits_decision_fk',
        }).onDelete('set null'),
        foreignKey({
            columns: [table.serverId, table.dependencyIssueId],
            foreignColumns: [issuesTable.serverId, issuesTable.id],
            name: 'issue_waits_dependency_issue_fk',
        }).onDelete('set null'),
        foreignKey({
            columns: [table.serverId, table.ownerAgentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'issue_waits_owner_agent_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.ownerTaskId],
            foreignColumns: [tasksTable.serverId, tasksTable.id],
            name: 'issue_waits_owner_task_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.ownerUserId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'issue_waits_owner_user_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.reminderId],
            foreignColumns: [remindersTable.serverId, remindersTable.id],
            name: 'issue_waits_reminder_fk',
        }).onDelete('set null'),
        check(
            'issue_waits_owner_shape',
            sql`num_nonnulls(${table.ownerUserId}, ${table.ownerAgentId}, ${table.ownerTaskId}) = 1`
        ),
        check('issue_waits_reason_length', sql`char_length(${table.reason}) between 1 and 500`),
        index('issue_waits_next_check_idx').on(table.serverId, table.nextCheckAt),
    ]
);
