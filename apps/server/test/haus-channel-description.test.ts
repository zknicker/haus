import { expect, test } from 'bun:test';
import { allChannelDescription } from '../src/servers/contracts.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestProject } from './project.fixture.ts';

const fixture = agentCreationFixture();

async function allChannel() {
    const chats = await fixture.owner.trpc.chat.list.query({ serverId: fixture.serverId });
    const all = chats.find((chat) => chat.isAll);
    if (!all) {
        throw new Error('The Server has no #all.');
    }
    return all;
}

test('a new Server seeds #all with its shared description', async () => {
    const all = await allChannel();

    expect(all.description).toBe(allChannelDescription);
    expect(allChannelDescription).toBe(
        'General channel for all members and team-wide announcements.'
    );
});

test('humans set, trim, clear, and keep a channel description', async () => {
    const created = await createTestProject(fixture.owner, {
        agentIds: [fixture.orbitAgentId],
        description: '  Release coordination.  ',
        name: 'releases',
        serverId: fixture.serverId,
    });
    expect(created.description).toBe('Release coordination.');

    const base = { chatId: created.id, serverId: fixture.serverId };
    const kept = await fixture.owner.trpc.project.update.mutate({ ...base, name: 'ship' });
    expect(kept.chat.description).toBe('Release coordination.');

    const cleared = await fixture.owner.trpc.project.update.mutate({
        ...base,
        description: '   ',
    });
    expect(cleared.chat.description).toBeNull();

    await expect(
        fixture.owner.trpc.project.update.mutate({ ...base, description: 'x'.repeat(501) })
    ).rejects.toThrow();

    const all = await allChannel();
    const allEdited = await fixture.owner.trpc.chat.updateAllChannel.mutate({
        chatId: all.id,
        description: allChannelDescription,
        serverId: fixture.serverId,
    });
    expect(allEdited.chat.description).toBe(allChannelDescription);
});
