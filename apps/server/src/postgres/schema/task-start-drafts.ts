import { sql } from 'drizzle-orm';
import {
    boolean,
    check,
    foreignKey,
    integer,
    pgTable,
    primaryKey,
    text,
    timestamp,
} from 'drizzle-orm/pg-core';
import { agentsTable, chatMessagesTable, chatsTable } from './agents-chats-messages.ts';

export const taskStartDraftsTable = pgTable(
    'task_start_drafts',
    {
        agentId: text('agent_id').notNull(),
        brief: text('brief').notNull(),
        chatId: text('chat_id').notNull(),
        issue: text('issue'),
        machine: text('machine'),
        model: text('model'),
        noRepo: boolean('no_repo').notNull().default(false),
        originMessageId: text('origin_message_id'),
        repo: text('repo'),
        repoRef: text('repo_ref'),
        requestId: text('request_id').notNull(),
        savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
        serverId: text('server_id').notNull(),
        sessionGeneration: integer('session_generation').notNull(),
        title: text('title'),
    },
    (table) => [
        primaryKey({
            columns: [table.serverId, table.agentId, table.sessionGeneration, table.chatId],
        }),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'task_start_drafts_agent_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId],
            foreignColumns: [chatsTable.serverId, chatsTable.id],
            name: 'task_start_drafts_chat_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId, table.originMessageId],
            foreignColumns: [
                chatMessagesTable.serverId,
                chatMessagesTable.chatId,
                chatMessagesTable.id,
            ],
            name: 'task_start_drafts_origin_fk',
        }).onDelete('cascade'),
        check(
            'task_start_drafts_shape',
            sql`${table.sessionGeneration} > 0 and (${table.repoRef} is null or ${table.repo} is not null) and not (${table.noRepo} and ${table.repo} is not null)`
        ),
    ]
);
