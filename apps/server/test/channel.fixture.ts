import type { SQL } from 'bun';
import type { HausClient } from './haus-client.ts';

export async function createTestChannel(
    client: Pick<HausClient, 'trpc'>,
    input: {
        agentIds?: readonly string[];
        name: string;
        serverId: string;
        userIds?: readonly string[];
    }
) {
    const { chat } = await client.trpc.chat.createChannel.mutate({
        agentIds: [...(input.agentIds ?? [])],
        name: input.name,
        serverId: input.serverId,
        userIds: [...(input.userIds ?? [])],
    });
    return chat;
}

export async function joinTestChannel(
    sql: SQL,
    input: {
        agentIds?: readonly string[];
        chatId: string;
        serverId: string;
        userIds?: readonly string[];
    }
) {
    for (const agentId of input.agentIds ?? []) {
        await sql`
            insert into channel_members (server_id, chat_id, agent_id)
            values (${input.serverId}, ${input.chatId}, ${agentId})
            on conflict do nothing
        `;
    }
    for (const userId of input.userIds ?? []) {
        await sql`
            insert into channel_members (server_id, chat_id, user_id)
            values (${input.serverId}, ${input.chatId}, ${userId})
            on conflict do nothing
        `;
    }
}
