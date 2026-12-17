import type { McpIcon, McpPreset } from '@haus/api';
import { sql } from 'drizzle-orm';
import {
    boolean,
    check,
    foreignKey,
    pgTable,
    primaryKey,
    text,
    timestamp,
    unique,
} from 'drizzle-orm/pg-core';
import { bunJsonb } from './bun-jsonb.ts';
import { decisionsTable } from './decisions.ts';
import { projectsTable } from './projects.ts';
import { serversTable } from './servers.ts';

export const mcpConnectionsTable = pgTable(
    'mcp_connections',
    {
        accountLabel: text('account_label'),
        auth: text('auth').notNull().$type<'headers' | 'none' | 'oauth'>(),
        connected: boolean('connected').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        headerNames: text('header_names').array().notNull(),
        icon: bunJsonb('icon').$type<McpIcon | null>(),
        id: text('id').primaryKey(),
        name: text('name').notNull(),
        preset: text('preset').$type<McpPreset | null>(),
        summary: text('summary'),
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        tools: text('tools').array().notNull(),
        url: text('url').notNull(),
    },
    (table) => [
        unique('mcp_connections_server_id_key').on(table.serverId, table.id),
        check('mcp_connections_id_shape', sql`${table.id} ~ '^mcp_[A-Za-z0-9_-]{16}$'`),
        check('mcp_connections_auth', sql`${table.auth} in ('none', 'headers', 'oauth')`),
        check(
            'mcp_connections_preset',
            sql`${table.preset} is null or ${table.preset} in ('github', 'gmail', 'google-calendar', 'merchbase', 'merchbase-atlas', 'merchbase-fulfillment', 'rankwrangler', 'x', 'coingecko', 'skool', 'cloudflare', 'handmade', 'tmterminal', 'factory', 'kittl')`
        ),
    ]
);

export const mcpSecretsTable = pgTable('mcp_secrets', {
    connectionId: text('connection_id')
        .primaryKey()
        .references(() => mcpConnectionsTable.id, { onDelete: 'cascade' }),
    secret: bunJsonb('secret').notNull().$type<Record<string, unknown>>(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const projectMcpConnectionGrantsTable = pgTable(
    'project_mcp_connection_grants',
    {
        connectionId: text('connection_id').notNull(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        projectId: text('project_id').notNull(),
        serverId: text('server_id').notNull(),
    },
    (table) => [
        primaryKey({
            columns: [table.serverId, table.projectId, table.connectionId],
            name: 'project_mcp_connection_grants_pk',
        }),
        foreignKey({
            columns: [table.serverId, table.projectId],
            foreignColumns: [projectsTable.serverId, projectsTable.chatId],
            name: 'project_mcp_connection_grants_project_fk',
        }).onDelete('cascade'),
        foreignKey({
            columns: [table.serverId, table.connectionId],
            foreignColumns: [mcpConnectionsTable.serverId, mcpConnectionsTable.id],
            name: 'project_mcp_connection_grants_connection_fk',
        }).onDelete('cascade'),
    ]
);

export const googleApprovalsTable = pgTable('google_approvals', {
    binding: text('binding').primaryKey(),
    connectionId: text('connection_id')
        .notNull()
        .references(() => mcpConnectionsTable.id, { onDelete: 'cascade' }),
    decisionId: text('decision_id')
        .notNull()
        .unique()
        .references(() => decisionsTable.id, { onDelete: 'cascade' }),
    requestState: text('request_state'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
});
