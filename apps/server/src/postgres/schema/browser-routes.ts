import { pgTable, primaryKey, text } from 'drizzle-orm/pg-core';
import { serversTable } from './servers.ts';

export const browserRoutesTable = pgTable(
    'browser_routes',
    {
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        domain: text('domain').notNull(),
        computerId: text('computer_id').notNull(),
    },
    (table) => [primaryKey({ columns: [table.serverId, table.domain] })]
);
