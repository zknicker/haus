import { afterAll, beforeAll, expect, test } from 'bun:test';
import { encodePng } from '../src/avatar-generation/normalization.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import type { HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();

let member: HausClient;

beforeAll(async () => {
    member = await fixture.signIn('user_agent_color_member', ['dana@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'dana@haus.test',
        serverId: fixture.serverId,
    });
    await member.trpc.invitation.accept.mutate({ token });
});

afterAll(() => {
    member.close();
});

function setColor(color: string | null, client = fixture.owner) {
    return client.trpc.agent.setColor.mutate({
        agentId: fixture.orbitAgentId,
        color,
        serverId: fixture.serverId,
    });
}

async function listedColor() {
    const agents = await fixture.owner.trpc.agent.list.query({ serverId: fixture.serverId });
    return agents.find((agent) => agent.id === fixture.orbitAgentId)?.color;
}

test('a Captain starts derived, takes a preset, and returns to derived', async () => {
    expect(await listedColor()).toBeNull();

    const set = await setColor('#2563eb');
    expect(set.color).toBe('#2563eb');
    expect(await listedColor()).toBe('#2563eb');

    const cleared = await setColor(null);
    expect(cleared.color).toBeNull();
    expect(await listedColor()).toBeNull();
});

test('custom colours round trip as lowercase hex and can return to automatic', async () => {
    expect((await setColor('#FFCB38')).color).toBe('#ffcb38');
    expect(await listedColor()).toBe('#ffcb38');
    await setColor(null);
    expect(await listedColor()).toBeNull();
});

test('invalid and transparent colours are refused at the boundary', async () => {
    for (const color of ['red', '#fff', '#123456ff', '#gggggg', '123456']) {
        await expect(setColor(color)).rejects.toThrow();
    }
    expect(await listedColor()).toBeNull();
});

test('only a Server Owner or Admin sets the colour', async () => {
    await expect(setColor('#16a34a', member)).rejects.toThrow(/Owner or Admin/u);
    expect(await listedColor()).toBeNull();
});

test('stored choices require canonical hex and automatic colours require presets', async () => {
    // WARNING: a bare Bun SQL query passed to `expect().rejects` is never started and spins forever.
    const run = async (query: PromiseLike<unknown>) => await query;
    const id = fixture.orbitAgentId;
    await expect(
        run(fixture.harness.sql`update agents set color = '#FFCB38' where id = ${id}`)
    ).rejects.toThrow(/agents_color/u);
    await expect(
        run(fixture.harness.sql`update agents set avatar_color = '#123456' where id = ${id}`)
    ).rejects.toThrow(/agents_avatar_color/u);
});

test('an avatar gives the Captain its colour; clearing it takes the colour away', async () => {
    const target = { agentId: fixture.orbitAgentId, kind: 'agent' as const };
    const serverId = fixture.serverId;
    await fixture.owner.trpc.avatar.set.mutate({
        bytesBase64: Buffer.from(solidPng([46, 160, 67])).toString('base64'),
        mediaType: 'image/png',
        serverId,
        target,
    });
    expect(await listedAgent()).toMatchObject({ avatarColor: '#16a34a', color: null });

    await fixture.owner.trpc.avatar.clear.mutate({ serverId, target });
    expect((await listedAgent())?.avatarColor).toBeNull();
});

async function listedAgent() {
    const agents = await fixture.owner.trpc.agent.list.query({ serverId: fixture.serverId });
    return agents.find((agent) => agent.id === fixture.orbitAgentId);
}

function solidPng(rgb: [number, number, number]) {
    const edge = 16;
    const pixels = Buffer.alloc(edge * edge * 4);
    for (let index = 0; index < edge * edge; index += 1) {
        pixels.set([...rgb, 255], index * 4);
    }
    return encodePng({ height: edge, pixels, width: edge });
}
