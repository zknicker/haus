import {
    foreignKey,
    type PgTableExtraConfigValue,
    pgTable,
    type UpdateDeleteAction,
} from 'drizzle-orm/pg-core';
import { agentColumns, agentConstraints } from './agent-columns.ts';
import { chatColumns, chatConstraints } from './chat-columns.ts';
import { chatMessageColumns, chatMessageConstraints } from './chat-message-columns.ts';

export const agentsTable = pgTable('agents', agentColumns, (table) => {
    const constraints: PgTableExtraConfigValue[] = [
        ...agentConstraints(table),
        foreignKey({
            columns: [table.serverId, table.creationMessageId],
            foreignColumns: [chatMessagesTable.serverId, chatMessagesTable.id],
            name: 'agents_creation_message_fk',
        }).onDelete('set null (creation_message_id)' as UpdateDeleteAction),
    ];
    return constraints;
});

export const chatsTable = pgTable('chats', chatColumns, (table) => [
    ...chatConstraints(table),
    foreignKey({
        columns: [table.serverId, table.captainAgentId],
        foreignColumns: [agentsTable.serverId, agentsTable.id],
        name: 'chats_captain_agent_fk',
    }),
]);

export const chatMessagesTable = pgTable('chat_messages', chatMessageColumns, (table) => [
    ...chatMessageConstraints(table),
    foreignKey({
        columns: [table.serverId, table.chatId],
        foreignColumns: [chatsTable.serverId, chatsTable.id],
        name: 'chat_messages_chat_fk',
    }).onDelete('cascade'),
    foreignKey({
        columns: [table.serverId, table.authorAgentId],
        foreignColumns: [agentsTable.serverId, agentsTable.id],
        name: 'chat_messages_author_agent_fk',
    }),
]);
