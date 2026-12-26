import { afterAll, beforeAll, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { readDeliveryState, setStopped } from '../src/agent-delivery/store.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentsTable,
    chatsTable,
    computersTable,
    projectsTable,
    serverMembershipsTable,
    serversTable,
    tasksTable,
    usersTable,
} from '../src/postgres/schema.ts';
import {
    assertAgentDeliveryAccess,
    assertAgentResetAccess,
    assertAgentRestartAccess,
} from '../src/server-agents/agent-delivery-control.ts';
import { ServerAccessDeniedError } from '../src/servers/server-access.ts';
import { restoreTaskForMessage } from '../src/tasks/task-restore-on-message.ts';
import { testAgentHome } from './agent-home.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test('any Server member may stop and start a Task agent, but not restart or reset it', async () => {
    const seed = await seedTask();
    const input = { agentId: seed.taskAgentId, serverId: seed.serverId };
    await assertAgentDeliveryAccess(connection.db, { id: seed.writerId }, input);
    await assertAgentDeliveryAccess(connection.db, { id: seed.bystanderId }, input);
    await expect(
        assertAgentRestartAccess(connection.db, { id: seed.writerId }, input)
    ).rejects.toThrow(/Only a Server Owner or Admin can restart an Agent/u);
    await expect(
        assertAgentResetAccess(connection.db, { id: seed.writerId }, input)
    ).rejects.toThrow(/Only a Server Owner or Admin can reset an Agent/u);
    await assertAgentRestartAccess(connection.db, { id: seed.ownerId }, input);
});

test('a person outside the Server, or a member on another Agent, is refused', async () => {
    const seed = await seedTask();
    await expect(
        assertAgentDeliveryAccess(
            connection.db,
            { id: await seedUser() },
            {
                agentId: seed.taskAgentId,
                serverId: seed.serverId,
            }
        )
    ).rejects.toBeInstanceOf(ServerAccessDeniedError);
    await expect(
        assertAgentDeliveryAccess(
            connection.db,
            { id: seed.writerId },
            {
                agentId: seed.captainAgentId,
                serverId: seed.serverId,
            }
        )
    ).rejects.toThrow(/someone who can write in its Task/u);
});

test('an archived Task leaves its agent to an Owner or Admin', async () => {
    const seed = await seedTask();
    await connection.db
        .update(tasksTable)
        .set({ archivedAt: new Date() })
        .where(eq(tasksTable.id, seed.taskId));
    const input = { agentId: seed.taskAgentId, serverId: seed.serverId };
    await expect(
        assertAgentDeliveryAccess(connection.db, { id: seed.writerId }, input)
    ).rejects.toThrow(/someone who can write in its Task/u);
    await assertAgentDeliveryAccess(connection.db, { id: seed.ownerId }, input);
});

test('a Task in an archived Project leaves its agent to an Owner or Admin', async () => {
    const seed = await seedTask();
    await connection.db
        .update(projectsTable)
        .set({ archivedAt: new Date(), archivedByUserId: seed.ownerId })
        .where(eq(projectsTable.id, seed.projectId));
    const input = { agentId: seed.taskAgentId, serverId: seed.serverId };
    await expect(
        assertAgentDeliveryAccess(connection.db, { id: seed.writerId }, input)
    ).rejects.toThrow(/someone who can write in its Task/u);
    await assertAgentDeliveryAccess(connection.db, { id: seed.ownerId }, input);
});

test('a message to a stopped active Task clears the Stop so its agent wakes', async () => {
    const seed = await seedTask();
    const input = { agentId: seed.taskAgentId, serverId: seed.serverId };
    await setStopped(connection.db, { ...input, stopped: true });
    await connection.db.transaction((tx) =>
        restoreTaskForMessage(tx, { chatId: seed.taskChatId, serverId: seed.serverId })
    );
    expect((await readDeliveryState(connection.db, input.agentId))?.stopped).toBe(false);
});

async function seedTask() {
    const db = connection.db;
    const serverId = createOpaqueId('srv');
    const [ownerId, writerId, bystanderId] = await Promise.all([
        seedUser(),
        seedUser(),
        seedUser(),
    ]);
    await db
        .insert(serversTable)
        .values({ displayName: 'Control', id: serverId, slug: createOpaqueId('slug') });
    await db.insert(serverMembershipsTable).values(
        [
            { role: 'owner' as const, userId: ownerId },
            { role: 'member' as const, userId: writerId },
            { role: 'member' as const, userId: bystanderId },
        ].map((member) => ({
            ...member,
            handle: `human-${randomBytes(4).toString('hex')}`,
            id: createOpaqueId('mem'),
            serverId,
        }))
    );
    const computerId = createOpaqueId('cmp');
    await db.insert(computersTable).values({
        attachedByUserId: ownerId,
        credentialHash: randomBytes(32).toString('hex'),
        id: computerId,
        serverId,
    });
    const projectId = await testAgentHome(db, serverId);
    const [captainAgentId, taskAgentId] = await Promise.all([
        seedAgent(serverId, computerId, projectId),
        seedAgent(serverId, computerId, projectId),
    ]);
    const taskChatId = createOpaqueId('cht');
    await db.insert(chatsTable).values({ id: taskChatId, kind: 'task', serverId });
    const taskId = createOpaqueId('tsk');
    await db.insert(tasksTable).values({
        agentId: taskAgentId,
        chatId: taskChatId,
        computerId,
        createdByUserId: writerId,
        id: taskId,
        model: 'fake-model',
        projectId,
        serverId,
        shortId: randomBytes(4).toString('hex'),
        title: 'Fix the export',
    });
    return {
        bystanderId,
        captainAgentId,
        ownerId,
        projectId,
        serverId,
        taskAgentId,
        taskChatId,
        taskId,
        writerId,
    };
}

async function seedUser() {
    const userId = createOpaqueId('usr');
    await connection.db
        .insert(usersTable)
        .values({ authSubject: createOpaqueId('clk'), id: userId });
    return userId;
}

async function seedAgent(serverId: string, computerId: string, projectId: string) {
    const agentId = createOpaqueId('agt');
    await connection.db.insert(agentsTable).values({
        computerId,
        desiredModelId: 'fake-model',
        desiredRuntimeId: 'fake',
        displayName: 'Ada',
        handle: `ada-${randomBytes(4).toString('hex')}`,
        homeProjectId: projectId,
        homeTimezone: 'UTC',
        id: agentId,
        serverId,
    });
    return agentId;
}
