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
} from 'drizzle-orm/pg-core';
import { chatsTable } from './agents-chats-messages.ts';
import { serverMembershipsTable } from './server-memberships.ts';

export const channelParticipantsTable = pgTable(
    'channel_participants',
    {
        chatId: text('chat_id').notNull(),
        chatKind: text('chat_kind').notNull().default('channel'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        serverId: text('server_id').notNull(),
        userId: text('user_id').notNull(),
    },
    (table) => [
        primaryKey({ columns: [table.serverId, table.chatId, table.userId] }),
        foreignKey({
            columns: [table.serverId, table.chatId, table.chatKind],
            foreignColumns: [chatsTable.serverId, chatsTable.id, chatsTable.kind],
            name: 'channel_participants_chat_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.userId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'channel_participants_membership_fk',
        }).onDelete('cascade'),
        index('channel_participants_user_idx').on(table.serverId, table.userId),
        check('channel_participants_kind', sql`${table.chatKind} = 'channel'`),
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
