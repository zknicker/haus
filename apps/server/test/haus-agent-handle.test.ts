import { expect, test } from 'bun:test';
import { artifactPublishResultSchema } from '@haus/api';
import { canonicalizeAgentMessageContentForPersistence } from '../src/chats/canonicalize-agent-references.ts';
import { connectHausDatabase } from '../src/postgres/connection.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { MemoryArtifactStorage } from './artifact-drive.fixture.ts';

const fixture = agentCreationFixture(undefined, { artifactStorage: new MemoryArtifactStorage() });

function rename(from: string, to: string) {
    return fixture.owner.trpc.agent.updateProfile.mutate({
        agentId: fixture.orbitAgentId,
        description: null,
        displayName: 'Rally',
        handleChange: { from, to },
        serverId: fixture.serverId,
    });
}

test('a handle change preserves the Captain and moves its Drive area without forwarding', async () => {
    const { serverId, orbitAgentId: agentId, owner, harness } = fixture;
    const target = { agentId, serverId };
    const before = await owner.trpc.agent.get.query(target);
    const token = await harness.humans.mintSessionToken('user_agent_creation_owner');
    const path = 'agents/orbit/notes/guide.md';
    const url = new URL(`/artifacts/${serverId}/publish`, harness.url);
    url.search = new URLSearchParams({ path, request_id: 'rename-guide' }).toString();
    const result = await fetch(url, {
        body: 'Keep this revision.',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' },
        method: 'PUT',
    });
    const { artifact } = artifactPublishResultSchema.parse(await result.json());
    for (const taken of ['PEER', 'Ada', 'all']) {
        await expect(rename('orbit', taken)).rejects.toThrow();
    }
    expect(await owner.trpc.agent.get.query(target)).toMatchObject({
        displayName: before.displayName,
        handle: 'orbit',
    });
    const saved = await rename('orbit', 'RALLY');
    expect(saved).toMatchObject({
        id: agentId,
        handle: 'rally',
        displayName: 'Rally',
        captainChatId: before.captainChatId,
    });
    await expect(rename('orbit', 'stale')).rejects.toThrow('handle changed');
    const changes = await harness.sql`
        select path, change, revision_id from drive_changes
        where server_id = ${serverId} and artifact_id = ${artifact.artifact_id} and area_id = ${'agent:' + agentId} order by sequence`;
    expect(changes).toEqual([
        { path, change: 'delete', revision_id: null },
        { path: 'agents/rally/notes/guide.md', change: 'put', revision_id: artifact.revision_id },
    ]);
    const runner = await fixture.mintRunner('run_check_handle');
    const get = (route: string) =>
        fetch(new URL(route, harness.url), {
            headers: { authorization: `Bearer ${runner.token}` },
        });
    expect((await get('/api/agent/artifacts/by-path?path=' + path)).status).toBe(404);
    expect((await get('/api/agent/profile?target=orbit')).status).toBe(404);
    expect((await get('/api/agent/profile?target=rally')).status).toBe(200);
    const profile = await get('/api/agent/profile');
    expect(await profile.json()).toMatchObject({
        profile: { handle: 'rally' },
        session: { memoryPath: 'agents/rally/MEMORY.md' },
    });
    const next = await owner.trpc.agent.updateProfile.mutate({
        ...target,
        description: null,
        displayName: 'Another name',
    });
    expect(next.handle).toBe('rally');
});

test('a working Captain keeps its handle until its turn finishes', async () => {
    const { harness, serverId, peerAgentId, computerId, owner } = fixture;
    await harness.sql`
        insert into agent_delivery (agent_id,server_id,active_run_id,active_run_computer_id,active_run_runtime_id,active_run_model_id,active_run_reasoning_effort)
        values (${peerAgentId}, ${serverId}, 'run_busy', ${computerId}, 'codex', 'gpt-5.6-sol', 'medium')
        on conflict (agent_id) do update set active_run_id='run_busy',active_run_computer_id=${computerId},
            active_run_runtime_id='codex',active_run_model_id='gpt-5.6-sol',active_run_reasoning_effort='medium'`;
    await expect(
        owner.trpc.agent.updateProfile.mutate({
            agentId: peerAgentId,
            description: null,
            displayName: 'New name',
            handleChange: { from: 'peer', to: 'another' },
            serverId,
        })
    ).rejects.toThrow('finish working');
    expect(await owner.trpc.agent.get.query({ agentId: peerAgentId, serverId })).toMatchObject({
        handle: 'peer',
        displayName: 'Peer',
    });
});

test('saved links and retries keep the original Captain when a bare handle goes stale', async () => {
    const { harness, owner, serverId } = fixture;
    const connection = await connectHausDatabase(harness.databaseUrl);
    try {
        const agentId = await fixture.createAgent('Taurus', 'taurus');
        const resolve = (content: string, existingContent?: string) =>
            canonicalizeAgentMessageContentForPersistence(connection.db, {
                serverId,
                content,
                existingContent,
            });
        const old = await resolve('Ask @taurus.');
        expect(old).toBe(`Ask [@taurus](agent://${agentId}).`);
        await owner.trpc.agent.updateProfile.mutate({
            agentId,
            description: null,
            displayName: 'George',
            handleChange: { from: 'taurus', to: 'george' },
            serverId,
        });
        expect(await resolve('Ask @taurus.')).toBe('Ask @taurus.');
        expect(await resolve('Ask @george.')).toBe(`Ask [@george](agent://${agentId}).`);
        expect(await resolve(old)).toBe(old);
        expect(await resolve('Ask @taurus.', old)).toBe(old);
    } finally {
        await connection.close();
    }
});

test('each effective rename queues one request in the Captain’s own chat', async () => {
    const { serverId, owner, harness } = fixture;
    const agentId = await fixture.createAgent('Beacon', 'beacon');
    const notices = () => harness.sql`
        select chats.captain_agent_id, agent_inbox.content
        from agent_inbox join chats on chats.id = agent_inbox.chat_id
        where agent_inbox.agent_id = ${agentId} and agent_inbox.source = 'agent_rename'
    `;
    const profile = { agentId, serverId, description: null, displayName: 'Rally' };
    const save = owner.trpc.agent.updateProfile.mutate;
    await expect(
        save({ ...profile, handleChange: { from: 'beacon', to: 'peer' } })
    ).rejects.toThrow();
    expect(await notices()).toHaveLength(0);
    await save({ ...profile, handleChange: { from: 'beacon', to: 'rallybiz' } });
    await save(profile);
    await save({ ...profile, description: 'Business lead' });
    const rows = await notices();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.captain_agent_id).toBe(agentId);
    expect(rows[0]?.content).toContain('Beacon');
    expect(rows[0]?.content).toContain('Rally');
    await save({ ...profile, displayName: 'Beacon' });
    expect(await notices()).toHaveLength(2);
    await save({
        ...profile,
        displayName: 'Beacon',
        handleChange: { from: 'rallybiz', to: 'beacon' },
    });
    expect(await notices()).toHaveLength(3);
});
