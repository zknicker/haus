import {
    foreignKey,
    index,
    integer,
    pgTable,
    primaryKey,
    text,
    timestamp,
    unique,
} from 'drizzle-orm/pg-core';
import { agentsTable } from './agents-chats-messages.ts';
import { serverMembershipsTable } from './server-memberships.ts';

export const captainFoldersTable = pgTable(
    'captain_folders',
    {
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        id: text('id').primaryKey(),
        name: text('name').notNull(),
        position: integer('position').notNull(),
        serverId: text('server_id').notNull(),
        userId: text('user_id').notNull(),
    },
    (table) => [
        unique('captain_folders_owner_id_unique').on(table.serverId, table.userId, table.id),
        index('captain_folders_owner_idx').on(table.serverId, table.userId, table.position),
        foreignKey({
            columns: [table.serverId, table.userId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'captain_folders_membership_fk',
        }).onDelete('cascade'),
    ]
);

export const captainFolderAgentsTable = pgTable(
    'captain_folder_agents',
    {
        agentId: text('agent_id').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        folderId: text('folder_id').notNull(),
        serverId: text('server_id').notNull(),
        userId: text('user_id').notNull(),
    },
    (table) => [
        primaryKey({ columns: [table.serverId, table.userId, table.agentId] }),
        foreignKey({
            columns: [table.serverId, table.userId, table.folderId],
            foreignColumns: [
                captainFoldersTable.serverId,
                captainFoldersTable.userId,
                captainFoldersTable.id,
            ],
            name: 'captain_folder_agents_folder_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'captain_folder_agents_agent_fk',
        }).onDelete('cascade'),
    ]
);
