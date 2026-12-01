import { sql } from 'drizzle-orm';
import { check, foreignKey, integer, pgTable, primaryKey, text, timestamp } from 'drizzle-orm/pg-core';
import { agentsTable } from './agents.ts';
import { chatMessagesTable } from './chat-messages.ts';
import { chatsTable } from './chats.ts';

/**
 * A Captain's `haus task start` that a freshness hold in `chat_id` stopped: the brief and its
 * start flags, so `--send-draft` starts it unchanged with the same request id. At most one per
 * Captain session and target chat, like `agent_message_drafts`.
 */
export const taskStartDraftsTable = pgTable(
    'task_start_drafts',
    {
        agentId: text('agent_id').notNull(),
        brief: text('brief').notNull(),
        chatId: text('chat_id').notNull(),
        issue: text('issue'),
        machine: text('machine'),
        model: text('model'),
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
            sql`${table.sessionGeneration} > 0 and (${table.repoRef} is null or ${table.repo} is not null)`
        ),
    ]
);
