import type { AgentExecutionOutline } from '@haus/api';
import {
    bigint,
    foreignKey,
    index,
    pgTable,
    primaryKey,
    text,
    timestamp,
} from 'drizzle-orm/pg-core';
import { agentsTable } from './agents-chats-messages.ts';
import { bunJsonb } from './bun-jsonb.ts';
import { serversTable } from './servers.ts';

export const agentExecutionJournalsTable = pgTable(
    'agent_execution_journals',
    {
        agentId: text('agent_id').notNull(),
        outline: bunJsonb('outline').$type<AgentExecutionOutline>(),
        outlineSequence: bigint('outline_sequence', { mode: 'number' }),
        runId: text('run_id').notNull(),
        runStartedAt: timestamp('run_started_at', { withTimezone: true }).notNull(),
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [
        primaryKey({
            columns: [table.serverId, table.agentId, table.runId],
            name: 'agent_execution_journals_pkey',
        }),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'agent_execution_journals_agent_fk',
        }).onDelete('cascade'),
        index('agent_execution_journals_started_idx').on(table.runStartedAt),
    ]
);

export const agentExecutionJournalRecordsTable = pgTable(
    'agent_execution_journal_records',
    {
        agentId: text('agent_id').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        record: bunJsonb('record').notNull(),
        runId: text('run_id').notNull(),
        sequence: bigint('sequence', { mode: 'number' }).notNull(),
        serverId: text('server_id').notNull(),
    },
    (table) => [
        primaryKey({
            columns: [table.serverId, table.agentId, table.runId, table.sequence],
            name: 'agent_execution_journal_records_pkey',
        }),
        foreignKey({
            columns: [table.serverId, table.agentId, table.runId],
            foreignColumns: [
                agentExecutionJournalsTable.serverId,
                agentExecutionJournalsTable.agentId,
                agentExecutionJournalsTable.runId,
            ],
            name: 'agent_execution_journal_records_run_fk',
        }).onDelete('cascade'),
    ]
);
