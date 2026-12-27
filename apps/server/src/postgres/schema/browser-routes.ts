import { sql } from 'drizzle-orm';
import { check, pgTable, text } from 'drizzle-orm/pg-core';
import { serversTable } from './servers.ts';

export const browserRoutesTable = pgTable(
    'browser_routes',
    {
        serverId: text('server_id')
            .primaryKey()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        computerId: text('computer_id').notNull(),
        domains: text('domains').array().notNull(),
    },
    (table) => [
        check('browser_routes_domains', sql`cardinality(${table.domains}) between 1 and 100`),
    ]
);
