import { sql } from 'drizzle-orm';
import {
    boolean,
    check,
    foreignKey,
    index,
    pgTable,
    primaryKey,
    text,
    timestamp,
    uniqueIndex,
} from 'drizzle-orm/pg-core';
import { agentsTable, chatsTable } from './agents-chats-messages.ts';
import { serverMembershipsTable } from './server-memberships.ts';

export const channelMembersTable = pgTable(
    'channel_members',
    {
        agentId: text('agent_id'),
        chatId: text('chat_id').notNull(),
        chatKind: text('chat_kind').notNull().default('channel'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        serverId: text('server_id').notNull(),
        userId: text('user_id'),
    },
    (table) => [
        uniqueIndex('channel_members_user_key')
            .on(table.serverId, table.chatId, table.userId)
            .where(sql`${table.userId} is not null`),
        uniqueIndex('channel_members_agent_key')
            .on(table.serverId, table.chatId, table.agentId)
            .where(sql`${table.agentId} is not null`),
        foreignKey({
            columns: [table.serverId, table.chatId, table.chatKind],
            foreignColumns: [chatsTable.serverId, chatsTable.id, chatsTable.kind],
            name: 'channel_members_chat_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.userId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'channel_members_membership_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.agentId],
            foreignColumns: [agentsTable.serverId, agentsTable.id],
            name: 'channel_members_agent_fk',
        }).onDelete('cascade'),
        index('channel_members_user_idx').on(table.serverId, table.userId),
        index('channel_members_agent_idx').on(table.serverId, table.agentId),
        check('channel_members_kind', sql`${table.chatKind} = 'channel'`),
        check('channel_members_shape', sql`num_nonnulls(${table.userId}, ${table.agentId}) = 1`),
    ]
);

export const captainChatMembersTable = pgTable(
    'captain_chat_members',
    {
        chatId: text('chat_id').notNull(),
        chatKind: text('chat_kind').notNull().default('captain'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        serverId: text('server_id').notNull(),
        subscribed: boolean('subscribed').notNull().default(true),
        updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
        userId: text('user_id').notNull(),
    },
    (table) => [
        primaryKey({ columns: [table.serverId, table.chatId, table.userId] }),
        foreignKey({
            columns: [table.serverId, table.chatId, table.chatKind],
            foreignColumns: [chatsTable.serverId, chatsTable.id, chatsTable.kind],
            name: 'captain_chat_members_chat_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.userId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'captain_chat_members_membership_fk',
        }).onDelete('cascade'),
        index('captain_chat_members_user_idx').on(table.serverId, table.userId),
        check('captain_chat_members_kind', sql`${table.chatKind} = 'captain'`),
    ]
);
