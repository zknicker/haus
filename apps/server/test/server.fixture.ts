import { createTestChannel } from './channel.fixture.ts';
import type { HausClient } from './haus-client.ts';

export async function createTestServer(
    owner: Pick<HausClient, 'trpc'>,
    input: { displayName: string; slug: string }
) {
    const server = await owner.trpc.server.create.mutate(input);
    const { id, name } = await createTestChannel(owner, { name: 'all', serverId: server.id });
    return { ...server, channels: [{ id, name }] as const };
}
