import { type BuildExtraConfigColumns, sql } from 'drizzle-orm';
import {
    check,
    foreignKey,
    integer,
    type PgTableExtraConfigValue,
    text,
    timestamp,
    unique,
    uniqueIndex,
} from 'drizzle-orm/pg-core';
import { serverMembershipsTable } from './server-memberships.ts';
import { serversTable } from './servers.ts';

export const chatColumns = {
    archivedAt: timestamp('archived_at', { withTimezone: true }),
    archivedByAgentId: text('archived_by_agent_id'),
    archivedByUserId: text('archived_by_user_id'),
    captainAgentId: text('captain_agent_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    deletedByUserId: text('deleted_by_user_id'),
    dmMemberOneStint: integer('dm_member_one_stint'),
    dmMemberOneUserId: text('dm_member_one_user_id'),
    dmMemberTwoStint: integer('dm_member_two_stint'),
    dmMemberTwoUserId: text('dm_member_two_user_id'),
    id: text('id').primaryKey(),
    kind: text('kind').notNull().$type<'captain' | 'channel' | 'dm' | 'task'>(),
    lastActivityAt: timestamp('last_activity_at', { withTimezone: true }),
    lastMessageSequence: integer('last_message_sequence').notNull().default(0),
    lastClaimNumber: integer('last_claim_number').notNull().default(0),
    name: text('name'),
    serverId: text('server_id')
        .notNull()
        .references(() => serversTable.id, { onDelete: 'cascade' }),
};

type ChatConfigColumns = BuildExtraConfigColumns<'chats', typeof chatColumns, 'pg'>;

export function chatConstraints(table: ChatConfigColumns) {
    const constraints: PgTableExtraConfigValue[] = [
        unique('chats_server_id_key').on(table.serverId, table.id),
        unique('chats_server_id_kind_key').on(table.serverId, table.id, table.kind),
        uniqueIndex('chats_server_channel_name_key')
            .on(table.serverId, sql`lower(${table.name})`)
            .where(sql`${table.kind} = 'channel'`),
        uniqueIndex('chats_server_dm_pair_key')
            .on(
                table.serverId,
                table.dmMemberOneUserId,
                table.dmMemberTwoUserId,
                table.dmMemberOneStint,
                table.dmMemberTwoStint
            )
            .where(sql`${table.kind} = 'dm'`),
        uniqueIndex('chats_server_captain_key')
            .on(table.serverId, table.captainAgentId)
            .where(sql`${table.kind} = 'captain'`),
        foreignKey({
            columns: [table.serverId, table.dmMemberOneUserId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'chats_dm_member_one_membership_fk',
        }),
        foreignKey({
            columns: [table.serverId, table.dmMemberTwoUserId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'chats_dm_member_two_membership_fk',
        }),
        check('chats_nonnegative_sequence', sql`${table.lastMessageSequence} >= 0`),
        check('chats_nonnegative_claim_number', sql`${table.lastClaimNumber} >= 0`),
        check('chats_kind', sql`${table.kind} in ('captain', 'channel', 'dm', 'task')`),
        check(
            'chats_archive_shape',
            sql`num_nonnulls(${table.archivedByUserId}, ${table.archivedByAgentId}) = num_nonnulls(${table.archivedAt})`
        ),
        check(
            'chats_delete_shape',
            sql`(${table.deletedAt} is null) = (${table.deletedByUserId} is null)`
        ),
        check(
            'chats_shape',
            sql`(
                (
                    ${table.kind} = 'channel'
                    and ${table.name} is not null
                    and ${table.captainAgentId} is null
                    and ${table.dmMemberOneStint} is null
                    and ${table.dmMemberOneUserId} is null
                    and ${table.dmMemberTwoStint} is null
                    and ${table.dmMemberTwoUserId} is null
                )
                or (
                    ${table.kind} = 'dm'
                    and ${table.name} is null
                    and ${table.dmMemberOneStint} is not null
                    and ${table.dmMemberOneUserId} is not null
                    and ${table.captainAgentId} is null
                    and ${table.dmMemberTwoStint} is not null
                    and ${table.dmMemberTwoUserId} is not null
                    and ${table.dmMemberOneUserId} collate "C" < ${table.dmMemberTwoUserId} collate "C"
                )
                or (
                    ${table.kind} = 'task'
                    and ${table.name} is null
                    and ${table.captainAgentId} is null
                    and ${table.dmMemberOneStint} is null
                    and ${table.dmMemberOneUserId} is null
                    and ${table.dmMemberTwoStint} is null
                    and ${table.dmMemberTwoUserId} is null
                )
                or (
                    ${table.kind} = 'captain'
                    and ${table.name} is null
                    and ${table.captainAgentId} is not null
                    and ${table.dmMemberOneStint} is null
                    and ${table.dmMemberOneUserId} is null
                    and ${table.dmMemberTwoStint} is null
                    and ${table.dmMemberTwoUserId} is null
                )
            )`
        ),
    ];
    return constraints;
}
