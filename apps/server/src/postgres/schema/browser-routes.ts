import { sql } from 'drizzle-orm';
import { check, foreignKey, pgTable, text } from 'drizzle-orm/pg-core';
import { agentsTable } from './agents-chats-messages.ts';

export const browserRoutesTable = pgTable(
    'browser_routes',
    {
        agentId: text('agent_id').primaryKey(),
        serverId: text('server_id').notNull(),
        computerId: text('computer_id').notNull(),
        domains: text('domains').array().notNull(),
    },
    (table) => [
        foreignKey({
            name: 'browser_routes_agent_fk',
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
        }).onDelete('cascade'),
        check('browser_routes_domains', sql`cardinality(${table.domains}) between 1 and 100`),
    ]
);
