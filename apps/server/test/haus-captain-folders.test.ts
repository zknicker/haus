import { afterAll, beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import type { HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();

let member: HausClient;

beforeAll(async () => {
    member = await fixture.signIn('user_captain_folders_member', ['sam@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'sam@haus.test',
        serverId: fixture.serverId,
    });
    await member.trpc.invitation.accept.mutate({ token });
});

afterAll(() => {
    member.close();
});

function folders(client = fixture.owner) {
    return client.trpc.captainFolder.list.query({ serverId: fixture.serverId });
}

function create(name: string, client = fixture.owner, agentId?: string) {
    return client.trpc.captainFolder.create.mutate({ agentId, name, serverId: fixture.serverId });
}

function move(folderId: string | null, client = fixture.owner, agentId = fixture.orbitAgentId) {
    return client.trpc.captainFolder.move.mutate({ agentId, folderId, serverId: fixture.serverId });
}

test('a person starts with no folders', async () => {
    expect(await folders()).toEqual({ folders: [] });
});

test('folders are one person’s own, in the order they were made', async () => {
    const first = await create('  Research  ');
    const second = await create('Ops', fixture.owner, fixture.orbitAgentId);
    const [research, ops] = second.folders;
    expect(first.folders).toEqual([{ agentIds: [], id: research!.id, name: 'Research' }]);
    expect(second.folders.map((folder) => folder.name)).toEqual(['Research', 'Ops']);
    expect(ops!.agentIds).toEqual([fixture.orbitAgentId]);
    expect(await folders(member)).toEqual({ folders: [] });

    const moved = await move(research!.id);
    expect(moved.folders.map((folder) => folder.agentIds)).toEqual([[fixture.orbitAgentId], []]);

    const unfiled = await move(null);
    expect(unfiled.folders.map((folder) => folder.agentIds)).toEqual([[], []]);

    await move(ops!.id);
    const renamed = await fixture.owner.trpc.captainFolder.rename.mutate({
        folderId: ops!.id,
        name: 'Operations',
        serverId: fixture.serverId,
    });
    expect(renamed.folders[1]).toEqual({
        agentIds: [fixture.orbitAgentId],
        id: ops!.id,
        name: 'Operations',
    });

    const deleted = await fixture.owner.trpc.captainFolder.delete.mutate({
        folderId: ops!.id,
        serverId: fixture.serverId,
    });
    expect(deleted.folders).toEqual([{ agentIds: [], id: research!.id, name: 'Research' }]);
});

test('another person cannot touch someone’s folder', async () => {
    const { folders: own } = await folders();
    const folderId = own[0]!.id;
    await expect(move(folderId, member)).rejects.toThrow(/No folder/u);
    await expect(
        member.trpc.captainFolder.rename.mutate({ folderId, name: 'x', serverId: fixture.serverId })
    ).rejects.toThrow(/No folder/u);
    await expect(
        member.trpc.captainFolder.delete.mutate({ folderId, serverId: fixture.serverId })
    ).rejects.toThrow(/No folder/u);
});

test('an unknown Captain or a blank name is refused', async () => {
    await expect(move(null, fixture.owner, 'agt_missing')).rejects.toThrow(/No Captain/u);
    await expect(create('   ')).rejects.toThrow();
});
