import { sql } from 'drizzle-orm';
import { check, foreignKey, index, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import { chatMessagesTable } from './agents-chats-messages.ts';
import { serversTable } from './servers.ts';

export const messageCausesTable = pgTable(
    'message_causes',
    {
        anchorChatId: text('anchor_chat_id'),
        askedChatId: text('asked_chat_id'),
        askedMessageId: text('asked_message_id'),
        attribution: text('attribution').notNull().$type<'explicit' | 'inferred'>(),
        createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
        description: text('description'),
        firedAt: timestamp('fired_at', { withTimezone: true }),
        kind: text('kind').notNull().$type<'message' | 'reminder_fire' | 'trigger_fire'>(),
        messageId: text('message_id').primaryKey(),
        ownerAgentId: text('owner_agent_id'),
        reminderFireId: text('reminder_fire_id'),
        reminderId: text('reminder_id'),
        serverId: text('server_id')
            .notNull()
            .references(() => serversTable.id, { onDelete: 'cascade' }),
        summary: text('summary'),
        title: text('title'),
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
        index('message_causes_asked_message_idx')
            .on(table.serverId, table.askedMessageId)
            .where(sql`${table.askedMessageId} is not null`),
        foreignKey({
            columns: [table.serverId, table.askedChatId, table.askedMessageId],
            foreignColumns: [
                chatMessagesTable.serverId,
                chatMessagesTable.chatId,
                chatMessagesTable.id,
            ],
            name: 'message_causes_asked_message_fk',
        }).onDelete('cascade'),
        check('message_causes_attribution', sql`${table.attribution} in ('explicit', 'inferred')`),
        check(
            'message_causes_kind',
            sql`${table.kind} in ('message', 'reminder_fire', 'trigger_fire')`
        ),
        check(
            'message_causes_shape',
            sql`case ${table.kind}
                when 'message' then
                    num_nonnulls(${table.askedChatId}, ${table.askedMessageId}) = 2
                    and num_nonnulls(
                        ${table.triggerId}, ${table.triggerFireId}, ${table.reminderId},
                        ${table.reminderFireId}, ${table.anchorChatId}, ${table.description},
                        ${table.firedAt}, ${table.ownerAgentId}, ${table.summary}, ${table.title}
                    ) = 0
                else
                    num_nonnulls(${table.askedChatId}, ${table.askedMessageId}) = 0
                    and num_nonnulls(
                        ${table.firedAt}, ${table.ownerAgentId}, ${table.summary}, ${table.title}
                    ) = 4
                    and num_nonnulls(${table.triggerId}, ${table.triggerFireId})
                        = case when ${table.kind} = 'trigger_fire' then 2 else 0 end
                    and num_nonnulls(${table.reminderId}, ${table.reminderFireId})
                        = case when ${table.kind} = 'reminder_fire' then 2 else 0 end
            end`
        ),
    ]
);
