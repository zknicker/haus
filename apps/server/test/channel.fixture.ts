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
