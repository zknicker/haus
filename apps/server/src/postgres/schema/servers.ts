import { boolean, pgTable, text, timestamp, uniqueIndex } from 'drizzle-orm/pg-core';

export const serversTable = pgTable(
    'servers',
    {
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        deletedAt: timestamp('deleted_at', { withTimezone: true }),
        displayName: text('display_name').notNull(),
        id: text('id').primaryKey(),
        idleCompaction: boolean('idle_compaction').notNull().default(false),
        slug: text('slug').notNull(),
    },
    (table) => [uniqueIndex('servers_slug_key').on(table.slug)]
);
