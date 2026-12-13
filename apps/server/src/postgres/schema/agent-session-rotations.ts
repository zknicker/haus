import { sql } from 'drizzle-orm';
import {
    check,
    foreignKey,
    integer,
    pgTable,
    primaryKey,
    text,
    timestamp,
} from 'drizzle-orm/pg-core';
import { agentsTable } from './agents-chats-messages.ts';

export const agentSessionRotationsTable = pgTable(
    'agent_session_rotations',
    {
        agentId: text('agent_id').notNull(),
        generation: integer('generation').notNull(),
        previousStartedAt: timestamp('previous_started_at', { withTimezone: true }),
        reason: text('reason')
            .notNull()
            .$type<'configuration' | 'full' | 'recovery' | 'runner' | 'session'>(),
        rotatedAt: timestamp('rotated_at', { withTimezone: true }).notNull().defaultNow(),
        serverId: text('server_id').notNull(),
    },
    (table) => [
        primaryKey({ columns: [table.serverId, table.agentId, table.generation] }),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'agent_session_rotations_agent_fk',
        }).onDelete('cascade'),
        check('agent_session_rotations_generation', sql`${table.generation} > 1`),
        check(
            'agent_session_rotations_reason',
            sql`${table.reason} in ('configuration', 'full', 'recovery', 'runner', 'session')`
        ),
    ]
);
