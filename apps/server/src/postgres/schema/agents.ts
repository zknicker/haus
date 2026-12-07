import { type AgentColor, type AgentReasoningEffort, agentColorPresets } from '@haus/api';
import { sql } from 'drizzle-orm';
import {
    boolean,
    check,
    foreignKey,
    integer,
    type PgTableExtraConfigValue,
    pgTable,
    text,
    timestamp,
    type UpdateDeleteAction,
    unique,
    uniqueIndex,
} from 'drizzle-orm/pg-core';
import { avatarsTable } from './avatars.ts';
import { bunJsonb } from './bun-jsonb.ts';
import { chatMessagesTable } from './chat-messages.ts';
import { computersTable } from './computers.ts';
import { modelConnectionsTable } from './model-connections.ts';
import { serverMembershipsTable } from './server-memberships.ts';
import { serversTable } from './servers.ts';

const presetList = agentColorPresets.map((preset) => `'${preset.color}'`).join(', ');

/**
 * Hosted Agent identity plus Server-owned desired execution configuration and
 * the Computer's last-reported effective state. Desired config survives Computer
 * downtime; effective state is what the assigned Computer actually resolved.
 */
export const agentsTable = pgTable(
    'agents',
    {
        /** The preset nearest the avatar's dominant colour; null without an avatar or for a grey one. */
        avatarColor: text('avatar_color').$type<AgentColor>(),
        avatarId: text('avatar_id').references(() => avatarsTable.id, { onDelete: 'set null' }),
        /**
         * The standing instruction the creating Agent wrote for this Agent. The
         * Computer renders it into the workspace memory it seeds, so the row is
         * what survives a reprovision, not the seeded file.
         */
        brief: text('brief'),
        /** A chosen preset hex (`agentColorSchema`); null lets the App derive one from the id. */
        color: text('color').$type<AgentColor>(),
        /**
         * A Server Owner or Admin made this Agent a connection admin: it may turn connection
         * access on and off for any Agent on its Server, itself included. Only a human sets it.
         */
        connectionAdmin: boolean('connection_admin').notNull().default(false),
        creationNonce: text('creation_nonce'),
        creationRequestHash: text('creation_request_hash'),
        computerId: text('computer_id'),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        createdByAgentId: text('created_by_agent_id'),
        createdByUserId: text('created_by_user_id'),
        /** The Agent-authored Message that carries this Agent's creation. */
        creationMessageId: text('creation_message_id'),
        /** A Captain's crew Machine (Capy's "Crew runs on"); null falls back to the Project's. */
        crewComputerId: text('crew_computer_id'),
        /** A Captain's crew model; null runs crew on the Captain's own model. */
        crewModel: text('crew_model'),
        desiredModelId: text('desired_model_id'),
        desiredReasoningEffort: text('desired_reasoning_effort')
            .notNull()
            .default('medium')
            .$type<AgentReasoningEffort>(),
        desiredRuntimeId: text('desired_runtime_id'),
        description: text('description'),
        displayName: text('display_name').notNull(),
        /** Background sub-agents the assigned Computer last reported running past their turn. */
        effectiveBackgroundSubagents: integer('effective_background_subagents')
            .notNull()
            .default(0),
        effectiveHausAgentAppliedAt: timestamp('effective_haus_agent_applied_at', {
            withTimezone: true,
        }),
        effectiveHausAgentStatus: text('effective_haus_agent_status').$type<
            'current' | 'failed' | 'pending'
        >(),
        effectiveHausAgentVersion: text('effective_haus_agent_version'),
        effectiveMissing: bunJsonb('effective_missing').$type<string[]>(),
        effectiveModelId: text('effective_model_id'),
        effectiveReasoningEffort: text('effective_reasoning_effort').$type<AgentReasoningEffort>(),
        effectiveReportedAt: timestamp('effective_reported_at', { withTimezone: true }),
        effectiveRuntimeId: text('effective_runtime_id'),
        handle: text('handle').notNull(),
        /** The Agent's one home Project (specs/projects.md#agents); only a retired Agent has none. */
        // Migration 0131 adds `agents_home_project_fk`; importing `projects` here would close a schema import cycle.
        homeProjectId: text('home_project_id'),
        homeTimezone: text('home_timezone').notNull(),
        id: text('id').primaryKey(),
        /** A Captain, or the hidden agent of one Task (ADR 0062), which no roster lists. */
        kind: text('kind').notNull().default('captain').$type<'captain' | 'task'>(),
        /**
         * The Agent's optional voice layer on top of the house personality, written by Owners,
         * Admins, or the Agent itself. It rides only the Agent's own start frame and self profile;
         * no roster, envelope, or other Agent reads it.
         */
        // Server 7.1.0 reads and writes this column during application rollback.
        conversationStyle: text('personality'),
        /** The model connection a human chose; null runs on the default for its model's provider. */
        modelConnectionId: text('model_connection_id'),
        /** A Captain's active human owner (ADR 0062); a Task agent has none. */
        ownerUserId: text('owner_user_id'),
        /**
         * Counts Machine changes (ADR 0057 decision 7). Work started under an older generation
         * (a Drive push, a call routed to the default Machine) is refused.
         */
        placementGeneration: integer('placement_generation').notNull().default(0),
        /** Counts full resets; a Drive push from a run of an earlier generation is refused. */
        resetGeneration: integer('reset_generation').notNull().default(0),
        retiredAt: timestamp('retired_at', { withTimezone: true }),
        /** One fully qualified emoji: the Agent's pickup reaction. Null means the default. */
        signatureEmoji: text('signature_emoji'),
        sessionGeneration: integer('session_generation').notNull().default(1),
        sessionResetKind: text('session_reset_kind')
            .notNull()
            .default('session')
            .$type<'full' | 'session'>(),
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
    },
    // The explicit return type breaks the type cycle with `chat_messages`,
    // which references this table back for its author foreign key.
    (table): PgTableExtraConfigValue[] => [
        unique('agents_server_id_key').on(table.serverId, table.id),
        uniqueIndex('agents_server_handle_key')
            .on(table.serverId, sql`lower(${table.handle})`)
            .where(sql`${table.retiredAt} is null`),
        foreignKey({
            columns: [table.serverId, table.computerId],
            foreignColumns: [computersTable.serverId, computersTable.id],
            name: 'agents_computer_fk',
        }),
        foreignKey({
            columns: [table.serverId, table.createdByAgentId],
            foreignColumns: [table.serverId, table.id],
            name: 'agents_created_by_agent_fk',
        }),
        // A bare `set null` on a composite foreign key nulls every referencing
        // column, including the not-null `server_id`, so deleting the creation
        // message would fail instead of detaching the link. PostgreSQL 16 takes
        // a column list on the action; Drizzle passes the action string through
        // untouched but types it as the plain action union, hence the cast.
        foreignKey({
            columns: [table.serverId, table.creationMessageId],
            foreignColumns: [chatMessagesTable.serverId, chatMessagesTable.id],
            name: 'agents_creation_message_fk',
        }).onDelete('set null (creation_message_id)' as UpdateDeleteAction),
        unique('agents_creation_message_key').on(table.serverId, table.creationMessageId),
        foreignKey({
            columns: [table.serverId, table.modelConnectionId],
            foreignColumns: [modelConnectionsTable.serverId, modelConnectionsTable.id],
            name: 'agents_model_connection_fk',
        }).onDelete('set null (model_connection_id)' as UpdateDeleteAction),
        unique('agents_creation_nonce_key').on(
            table.serverId,
            table.createdByAgentId,
            table.creationNonce
        ),
        check(
            'agents_creation_request',
            sql`(${table.creationNonce} is null and ${table.creationRequestHash} is null)
                or (${table.createdByAgentId} is not null and ${table.creationNonce} is not null
                    and ${table.creationRequestHash} is not null)`
        ),
        foreignKey({
            columns: [table.serverId, table.crewComputerId],
            foreignColumns: [computersTable.serverId, computersTable.id],
            name: 'agents_crew_computer_fk',
        }).onDelete('set null (crew_computer_id)' as UpdateDeleteAction),
        foreignKey({
            columns: [table.serverId, table.ownerUserId],
            foreignColumns: [serverMembershipsTable.serverId, serverMembershipsTable.userId],
            name: 'agents_owner_membership_fk',
        }),
        check('agents_owner_shape', sql`${table.kind} = 'captain' or ${table.ownerUserId} is null`),
        check('agents_kind', sql`${table.kind} in ('captain', 'task')`),
        check(
            'agents_color',
            sql`${table.color} is null or (${table.kind} = 'captain' and ${table.color} in (${sql.raw(presetList)}))`
        ),
        check(
            'agents_avatar_color',
            sql`${table.avatarColor} is null or ${table.avatarColor} in (${sql.raw(presetList)})`
        ),
        check(
            'agents_home_project_shape',
            sql`case when ${table.kind} = 'task'
                then ${table.homeProjectId} is null
                else ${table.homeProjectId} is not null or ${table.retiredAt} is not null end`
        ),
        check(
            'agents_crew_shape',
            sql`${table.kind} = 'captain' or (${table.crewComputerId} is null and ${table.crewModel} is null)`
        ),
        check(
            'agents_crew_model_length',
            sql`${table.crewModel} is null or char_length(${table.crewModel}) between 1 and 128`
        ),
        check(
            'agents_reasoning_effort',
            sql`${table.desiredReasoningEffort} in ('default', 'low', 'medium', 'high', 'xhigh', 'max')`
        ),
        check(
            'agents_effective_reasoning_effort',
            sql`${table.effectiveReasoningEffort} is null or ${table.effectiveReasoningEffort} in ('default', 'low', 'medium', 'high', 'xhigh', 'max')`
        ),
        check(
            'agents_haus_agent_status',
            sql`${table.effectiveHausAgentStatus} is null or ${table.effectiveHausAgentStatus} in ('current', 'failed', 'pending')`
        ),
        check('agents_positive_session_generation', sql`${table.sessionGeneration} > 0`),
        check('agents_placement_generation', sql`${table.placementGeneration} >= 0`),
        check('agents_session_reset_kind', sql`${table.sessionResetKind} in ('full', 'session')`),
        check(
            'agents_handle_grammar',
            sql`${table.handle} ~ '^[a-z0-9][a-z0-9-]{1,30}$' and lower(${table.handle}) not in ('agent', 'agents', 'all', 'busy', 'everyone', 'haus', 'here', 'human', 'humans', 'idle', 'system')`
        ),
        check(
            'agents_description_length',
            sql`${table.description} is null or char_length(${table.description}) between 1 and 500`
        ),
        check(
            'agents_conversation_style_length',
            sql`${table.conversationStyle} is null or char_length(${table.conversationStyle}) between 1 and 2000`
        ),
        check(
            'agents_signature_emoji_length',
            sql`${table.signatureEmoji} is null or char_length(${table.signatureEmoji}) between 1 and 64`
        ),
        check(
            'agents_brief_length',
            sql`${table.brief} is null or char_length(${table.brief}) between 1 and 4000`
        ),
        check(
            'agents_configuration',
            sql`(
                (${table.computerId} is null and ${table.desiredRuntimeId} is null and ${table.desiredModelId} is null)
                or (${table.computerId} is not null and ${table.desiredRuntimeId} is not null and ${table.desiredModelId} is not null)
            )`
        ),
    ]
);
