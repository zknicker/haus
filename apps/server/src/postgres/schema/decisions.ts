import type { DecisionCloseReason, DecisionStatus } from '@haus/api';
import { sql } from 'drizzle-orm';
import {
    check,
    foreignKey,
    index,
    integer,
    pgTable,
    text,
    timestamp,
    unique,
} from 'drizzle-orm/pg-core';
import { agentsTable, chatMessagesTable } from './agents-chats-messages.ts';
import { serverMembershipsTable } from './server-memberships.ts';

export const decisionsTable = pgTable(
    'decisions',
    {
        addresseeUserId: text('addressee_user_id').notNull(),
        answerOptionIndex: integer('answer_option_index'),
        askerAgentId: text('asker_agent_id').notNull(),
        chatId: text('chat_id').notNull(),
        closedAt: timestamp('closed_at', { withTimezone: true }),
        closeMessageId: text('close_message_id'),
        closeReason: text('close_reason').$type<DecisionCloseReason>(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        dueAt: timestamp('due_at', { withTimezone: true }),
        evidence: text('evidence').notNull(),
        id: text('id').primaryKey(),
        messageId: text('message_id').notNull(),
        requestedIssueCode: text('requested_issue_code'),
        requestedReviewAt: timestamp('requested_review_at', { withTimezone: true }),
        options: text('options').array().notNull(),
        question: text('question').notNull(),
        recommendedIndex: integer('recommended_index').notNull(),
        serverId: text('server_id').notNull(),
        status: text('status').notNull().default('open').$type<DecisionStatus>(),
    },
    (table) => [
        unique('decisions_server_id_key').on(table.serverId, table.id),
        unique('decisions_message_key').on(table.serverId, table.messageId),
        foreignKey({
            columns: [table.serverId, table.chatId, table.messageId],
            foreignColumns: [
                chatMessagesTable.serverId,
                chatMessagesTable.chatId,
                chatMessagesTable.id,
            ],
            name: 'decisions_message_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.chatId, table.closeMessageId],
            foreignColumns: [
                chatMessagesTable.serverId,
                chatMessagesTable.chatId,
                chatMessagesTable.id,
            ],
            name: 'decisions_close_message_fk',
        }),
        foreignKey({
            columns: [table.serverId, table.askerAgentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'decisions_asker_agent_fk',
        }),
        foreignKey({
            columns: [table.serverId, table.addresseeUserId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'decisions_addressee_membership_fk',
        }),
        check('decisions_id_shape', sql`${table.id} ~ '^dcs_[A-Za-z0-9_-]{16}$'`),
        check(
            'decisions_status',
            sql`${table.status} in ('open', 'answered', 'withdrawn', 'closed')`
        ),
        check(
            'decisions_close_reason',
            sql`${table.closeReason} is null or ${table.closeReason} in ('addressee_left', 'asker_retired', 'source_closed')`
        ),
        check('decisions_question_length', sql`char_length(${table.question}) between 1 and 80`),
        check('decisions_evidence_length', sql`char_length(${table.evidence}) between 1 and 280`),
        check(
            'decisions_options_shape',
            sql`cardinality(${table.options}) between 2 and 4
                and array_position(${table.options}, null) is null`
        ),
        check(
            'decisions_recommended_index',
            sql`${table.recommendedIndex} >= 0 and ${table.recommendedIndex} < cardinality(${table.options})`
        ),
        check(
            'decisions_answer_option_index',
            sql`${table.answerOptionIndex} is null or (
                ${table.answerOptionIndex} >= 0
                and ${table.answerOptionIndex} < cardinality(${table.options})
            )`
        ),
        check(
            'decisions_close_shape',
            sql`(${table.closedAt} is null) = (${table.status} = 'open')
                and (${table.closeReason} is not null) = (${table.status} = 'closed')
                and (${table.closeMessageId} is not null) = (${table.status} = 'answered')
                and (${table.answerOptionIndex} is null or ${table.status} = 'answered')`
        ),
        index('decisions_addressee_open_idx')
            .on(table.serverId, table.addresseeUserId, table.createdAt)
            .where(sql`${table.status} = 'open'`),
    ]
);
