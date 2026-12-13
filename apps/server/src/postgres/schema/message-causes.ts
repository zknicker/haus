import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { chatMessagesTable } from './agents-chats-messages.ts';
import { serversTable } from './servers.ts';

export const messageCausesTable = pgTable(
    'message_causes',
    {
        anchorChatId: text('anchor_chat_id'),
        attribution: text('attribution').notNull().$type<'explicit' | 'inferred'>(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        description: text('description'),
        firedAt: timestamp('fired_at', { withTimezone: true }).notNull(),
        kind: text('kind').notNull().$type<'reminder_fire' | 'trigger_fire'>(),
        messageId: text('message_id').primaryKey(),
        ownerAgentId: text('owner_agent_id').notNull(),
        reminderFireId: text('reminder_fire_id'),
        reminderId: text('reminder_id'),
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        summary: text('summary').notNull(),
        title: text('title').notNull(),
        triggerFireId: text('trigger_fire_id'),
        triggerId: text('trigger_id'),
    },
    (table) => [
        index('message_causes_trigger_fire_idx').on(table.serverId, table.triggerFireId),
        index('message_causes_reminder_fire_idx').on(table.serverId, table.reminderFireId),
        foreignKey({
            columns: [table.serverId, table.messageId],
            foreignColumns: [chatMessagesTable.serverId, chatMessagesTable.id],
            name: 'message_causes_message_fk',
        }).onDelete('cascade'),
        check('message_causes_attribution', sql`${table.attribution} in ('explicit', 'inferred')`),
        check('message_causes_kind', sql`${table.kind} in ('reminder_fire', 'trigger_fire')`),
        check(
            'message_causes_shape',
            sql`(
                ${table.kind} = 'trigger_fire'
                and ${table.triggerId} is not null
                and ${table.triggerFireId} is not null
                and ${table.reminderId} is null
                and ${table.reminderFireId} is null
            ) or (
                ${table.kind} = 'reminder_fire'
                and ${table.reminderId} is not null
                and ${table.reminderFireId} is not null
                and ${table.triggerId} is null
                and ${table.triggerFireId} is null
            )`
        ),
    ]
);
