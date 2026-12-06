import { afterAll, beforeAll, expect, test } from 'bun:test';
import { gateInvocation } from '../src/agent-invocations/invocation-gate.ts';
import {
    readAccessibleComputerIds,
    readAgentAccess,
    readAgentsBarredFrom,
} from '../src/computer-access/agent-access.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';

const fixture = agentCreationFixture();
const studioId = `cmp_${'s'.repeat(16)}`;
let connection: HausConnection;

async function access(agentId: string, computerId: string) {
    return await readAgentAccess(connection.db, {
        agentId,
        computerId,
        serverId: fixture.serverId,
    });
}

function seedOnStudio(input: { captainId?: string; starterUserId?: string }) {
    return seedTaskAgent(fixture.harness, {
        ...input,
        computerId: studioId,
        projectId: fixture.channelId,
        serverId: fixture.serverId,
    });
}

async function setScope(scope: 'private' | 'shared') {
    await fixture.harness
        .sql`update computers set agent_access_scope = ${scope} where id = ${studioId}`;
}

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    await fixture.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, health)
        values (${studioId}, ${fixture.serverId}, ${fixture.ownerUserId}, ${'5'.repeat(64)}, 'healthy')
    `;
});

afterAll(async () => {
    await connection?.close();
});

test('a Private Mac runs the Tasks whose Machine it is and bars Captains homed elsewhere', async () => {
    const crew = await seedOnStudio({ captainId: fixture.orbitAgentId });
    const persons = await seedOnStudio({ starterUserId: fixture.ownerUserId });
    expect(await access(crew.agentId, studioId)).toBe('allowed');
    expect(await access(persons.agentId, studioId)).toBe('allowed');
    expect(await access(fixture.orbitAgentId, studioId)).toBe('no-access');
    expect(await access(fixture.orbitAgentId, fixture.computerId)).toBe('allowed');
    expect([
        ...(await readAccessibleComputerIds(connection.db, {
            ...crew,
            serverId: fixture.serverId,
        })),
    ]).toEqual([studioId]);
    const barred = (await readAgentsBarredFrom(connection.db, studioId)).map(
        ({ agentId }) => agentId
    );
    expect(barred).toContain(fixture.orbitAgentId);
    expect(barred).not.toContain(crew.agentId);
    expect(barred).not.toContain(persons.agentId);
});

test('a Shared Mac runs every active Captain and Task', async () => {
    const crew = await seedOnStudio({ captainId: fixture.peerAgentId });
    await setScope('shared');
    expect(await access(fixture.orbitAgentId, studioId)).toBe('allowed');
    expect(await access(fixture.peerAgentId, studioId)).toBe('allowed');
    expect(await access(crew.agentId, studioId)).toBe('allowed');
    await setScope('private');
});

test('an active Task reaches Shared Macs with computer and is refused no-access on other Private Macs', async () => {
    const crew = await seedOnStudio({ captainId: fixture.peerAgentId });
    expect(await access(crew.agentId, fixture.computerId)).toBe('no-access');
    const privateGate = await gateInvocation(connection.db, {
        agentId: crew.agentId,
        computerId: fixture.computerId,
        online: true,
        operation: { command: 'pwd', kind: 'bash' },
        serverId: fixture.serverId,
    });
    expect(privateGate).toMatchObject({ kind: 'refuse', refusal: 'no-access' });
    const barredPrivate = (await readAgentsBarredFrom(connection.db, fixture.computerId)).map(
        ({ agentId }) => agentId
    );
    expect(barredPrivate).toContain(crew.agentId);

    await fixture.harness
        .sql`update computers set agent_access_scope = 'shared' where id = ${fixture.computerId}`;
    expect(await access(crew.agentId, fixture.computerId)).toBe('allowed');
    expect(
        await readAccessibleComputerIds(connection.db, {
            ...crew,
            serverId: fixture.serverId,
        })
    ).toEqual(new Set([studioId, fixture.computerId]));
    const sharedGate = await gateInvocation(connection.db, {
        agentId: crew.agentId,
        computerId: fixture.computerId,
        online: true,
        operation: { command: 'pwd', kind: 'bash' },
        serverId: fixture.serverId,
    });
    expect(sharedGate).toEqual({ kind: 'send' });
    const barredShared = (await readAgentsBarredFrom(connection.db, fixture.computerId)).map(
        ({ agentId }) => agentId
    );
    expect(barredShared).not.toContain(crew.agentId);
    await fixture.harness
        .sql`update computers set agent_access_scope = 'private' where id = ${fixture.computerId}`;
});

test('computer use off refuses every agent’s desktop call on that Mac', async () => {
    const crew = await seedOnStudio({ captainId: fixture.orbitAgentId });
    await setScope('shared');
    const desktop = (agentId: string) =>
        gateInvocation(connection.db, {
            agentId,
            computerId: studioId,
            online: true,
            operation: { args: ['snapshot'], kind: 'desktop' },
            serverId: fixture.serverId,
        });
    expect(await desktop(crew.agentId)).toMatchObject({ kind: 'refuse', refusal: 'off' });
    expect(await desktop(fixture.orbitAgentId)).toMatchObject({ kind: 'refuse', refusal: 'off' });

    await fixture.harness
        .sql`update computers set computer_use_enabled = true where id = ${studioId}`;
    expect(await desktop(crew.agentId)).toEqual({ kind: 'send' });
    expect(await desktop(fixture.orbitAgentId)).toEqual({ kind: 'send' });
    await setScope('private');
});

test('an archived Task runs nowhere', async () => {
    const crew = await seedOnStudio({ captainId: fixture.orbitAgentId });
    await fixture.harness.sql`update tasks set archived_at = now() where id = ${crew.taskId}`;
    expect(await access(crew.agentId, studioId)).toBe('no-access');
    expect([
        ...(await readAccessibleComputerIds(connection.db, {
            ...crew,
            serverId: fixture.serverId,
        })),
    ]).toEqual([]);
});
