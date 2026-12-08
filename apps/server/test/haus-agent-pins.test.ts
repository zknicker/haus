import { afterAll, beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import type { HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();

let member: HausClient;

beforeAll(async () => {
    member = await fixture.signIn('user_agent_pins_member', ['pat@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'pat@haus.test',
        serverId: fixture.serverId,
    });
    await member.trpc.invitation.accept.mutate({ token });
});

afterAll(() => {
    member.close();
});

function pins(client = fixture.owner) {
    return client.trpc.agent.pins.query({ serverId: fixture.serverId });
}

function setPinned(pinned: boolean, client = fixture.owner, agentId = fixture.orbitAgentId) {
    return client.trpc.agent.setPinned.mutate({ agentId, pinned, serverId: fixture.serverId });
}

test('every Captain starts pinned for everyone', async () => {
    expect(await pins()).toEqual({ unpinnedAgentIds: [] });
    expect(await pins(member)).toEqual({ unpinnedAgentIds: [] });
});

test('an unpin is one person’s own, and pinning again removes it', async () => {
    expect(await setPinned(false)).toEqual({ unpinnedAgentIds: [fixture.orbitAgentId] });
    expect(await setPinned(false)).toEqual({ unpinnedAgentIds: [fixture.orbitAgentId] });
    expect(await pins(member)).toEqual({ unpinnedAgentIds: [] });

    expect(await setPinned(true)).toEqual({ unpinnedAgentIds: [] });
    expect(await pins()).toEqual({ unpinnedAgentIds: [] });
});

test('a Member pins for themselves too', async () => {
    expect(await setPinned(false, member)).toEqual({ unpinnedAgentIds: [fixture.orbitAgentId] });
    expect(await pins()).toEqual({ unpinnedAgentIds: [] });
    await setPinned(true, member);
});

test('an unknown Captain is refused', async () => {
    await expect(setPinned(false, fixture.owner, 'agt_missing')).rejects.toThrow(/No Captain/u);
});
