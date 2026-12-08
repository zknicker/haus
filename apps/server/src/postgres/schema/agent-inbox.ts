import type { AddressedReason, TaskDeliveryMode } from '@haus/api';
import { sql } from 'drizzle-orm';
import {
    boolean,
    check,
    foreignKey,
    index,
    integer,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uniqueIndex,
} from 'drizzle-orm/pg-core';
import { agentsTable } from './agents.ts';
import { bunJsonb } from './bun-jsonb.ts';
import { chatMessagesTable } from './chat-messages.ts';
import { chatsTable } from './chats.ts';
import { serversTable } from './servers.ts';

export const agentInboxCursorsTable = pgTable(
    'agent_inbox_cursors',
    {
        agentId: text('agent_id').notNull(),
        chatId: text('chat_id').notNull(),
        heldThroughSequence: integer('held_through_sequence').notNull().default(0),
        seenUpToSequence: integer('seen_up_to_sequence').notNull().default(0),
        serverId: text('server_id').notNull(),
        sessionGeneration: integer('session_generation').notNull(),
        updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        primaryKey({
            columns: [table.serverId, table.agentId, table.sessionGeneration, table.chatId],
        }),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'agent_inbox_cursors_agent_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId],
            foreignColumns: [chatsTable.serverId, chatsTable.id],
            name: 'agent_inbox_cursors_chat_fk',
        }).onDelete('cascade'),
        check(
            'agent_inbox_cursors_nonnegative',
            sql`${table.seenUpToSequence} >= 0
                and ${table.sessionGeneration} > 0`
        ),
    ]
);

export const agentInboxExactVisibilityTable = pgTable(
    'agent_inbox_exact_visibility',
    {
        agentId: text('agent_id').notNull(),
        chatId: text('chat_id').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        messageId: text('message_id').notNull(),
        seenAt: timestamp('seen_at', { withTimezone: true }),
        servedRunId: text('served_run_id'),
        serverId: text('server_id').notNull(),
        servedAt: timestamp('served_at', { withTimezone: true }),
        settledRunId: text('settled_run_id'),
        sessionGeneration: integer('session_generation').notNull(),
    },
    (table) => [
        primaryKey({
            columns: [
                table.serverId,
                table.agentId,
                table.sessionGeneration,
                table.chatId,
                table.messageId,
            ],
        }),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'agent_inbox_exact_visibility_agent_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId],
            foreignColumns: [chatsTable.serverId, chatsTable.id],
            name: 'agent_inbox_exact_visibility_chat_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.messageId],
            foreignColumns: [chatMessagesTable.serverId, chatMessagesTable.id],
            name: 'agent_inbox_exact_visibility_message_fk',
        }).onDelete('cascade'),
        // Chat engagement reads one run's visibility at a time (ADR 0035).
        index('agent_inbox_exact_visibility_run_idx').on(table.agentId, table.servedRunId),
        check('agent_inbox_exact_visibility_generation', sql`${table.sessionGeneration} > 0`),
    ]
);

export const agentMessageDraftsTable = pgTable(
    'agent_message_drafts',
    {
        agentId: text('agent_id').notNull(),
        attachmentIds: bunJsonb('attachment_ids').notNull().$type<string[]>().default([]),
        chatId: text('chat_id').notNull(),
        content: text('content').notNull(),
        reholdCount: integer('rehold_count').notNull(),
        replyToMessageId: text('reply_to_message_id'),
        savedAt: timestamp('saved_at', { withTimezone: true }).notNull().defaultNow(),
        serverId: text('server_id').notNull(),
        sessionGeneration: integer('session_generation').notNull(),
    },
    (table) => [
        primaryKey({
            columns: [table.serverId, table.agentId, table.sessionGeneration, table.chatId],
        }),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'agent_message_drafts_agent_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId],
            foreignColumns: [chatsTable.serverId, chatsTable.id],
            name: 'agent_message_drafts_chat_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId, table.replyToMessageId],
            foreignColumns: [
                chatMessagesTable.serverId,
                chatMessagesTable.chatId,
                chatMessagesTable.id,
            ],
            name: 'agent_message_drafts_reply_parent_fk',
        }).onDelete('cascade'),
        check(
            'agent_message_drafts_shape',
            sql`${table.reholdCount} > 0 and ${table.sessionGeneration} > 0`
        ),
    ]
);

export const agentInboxTable = pgTable(
    'agent_inbox',
    {
        acceptedAt: timestamp('accepted_at', { withTimezone: true }),
        addressedReason: text('addressed_reason').$type<AddressedReason>(),
        agentId: text('agent_id').notNull(),
        chatId: text('chat_id'),
        content: text('content').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        dedupeKey: text('dedupe_key').notNull(),
        /**
         * How a message reaches a Task agent (ADR 0062): `steer` at its next tool boundary,
         * `interrupt` aborting the live turn, or `queue` after the turn settles. Every other
         * row is `steer`, which is today's busy notice.
         */
        delivery: text('delivery').notNull().default('steer').$type<TaskDeliveryMode>(),
        id: text('id').primaryKey(),
        mentioned: boolean('mentioned').notNull().default(false),
        noticeRunId: text('notice_run_id'),
        startNoticeRunId: text('start_notice_run_id'),
        runId: text('run_id'),
        seenAt: timestamp('seen_at', { withTimezone: true }),
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        servedAt: timestamp('served_at', { withTimezone: true }),
        settledRunId: text('settled_run_id'),
        source: text('source').notNull().default('human'),
        state: text('state')
            .notNull()
            .default('queued')
            .$type<'queued' | 'accepted' | 'served' | 'seen'>(),
        taskFollowReactivated: boolean('task_follow_reactivated').notNull().default(false),
        undeliveredReason: text('undelivered_reason'),
    },
    (table) => [
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'agent_inbox_agent_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId],
            foreignColumns: [chatsTable.serverId, chatsTable.id],
            name: 'agent_inbox_chat_fk',
        }).onDelete('cascade'),
        uniqueIndex('agent_inbox_dedupe_key').on(table.serverId, table.agentId, table.dedupeKey),
        index('agent_inbox_queue_idx').on(table.serverId, table.agentId, table.createdAt),
        index('agent_inbox_queued_idx')
            .on(table.serverId, table.agentId, table.createdAt)
            .where(sql`${table.state} = 'queued'`),
        index('agent_inbox_run_idx')
            .on(table.agentId, table.runId)
            .where(sql`${table.state} <> 'seen'`),
        index('agent_inbox_notice_run_idx')
            .on(table.agentId, table.noticeRunId)
            .where(sql`${table.state} <> 'seen'`),
        index('agent_inbox_addressed_idx')
            .on(table.serverId, table.agentId)
            .where(sql`${table.addressedReason} is not null and ${table.state} <> 'seen'`),
        check(
            'agent_inbox_addressed_reason',
            sql`${table.addressedReason} is null
                or ${table.addressedReason} in ('captain_chat', 'task_chat', 'mention', 'routing', 'sole')`
        ),
        check(
            'agent_inbox_chat',
            sql`(${table.chatId} is null) = (${table.source} in ('subagent', 'drive_conflict', 'process_exit', 'issue_assignment', 'issue_event', 'crew_finish', 'memory_tidy'))`
        ),
        check('agent_inbox_delivery', sql`${table.delivery} in ('steer', 'interrupt', 'queue')`),
        check(
            'agent_inbox_undelivered_shape',
            sql`${table.undeliveredReason} is null or (${table.state} = 'seen'
                and char_length(${table.undeliveredReason}) between 1 and 500)`
        ),
        check('agent_inbox_id_shape', sql`${table.id} ~ '^inb_[A-Za-z0-9_-]{16}$'`),
        check('agent_inbox_state', sql`${table.state} in ('queued', 'accepted', 'served', 'seen')`),
    ]
);
