import { afterAll, beforeAll, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { ingestUpdateProgress } from '../src/computers/ingest-update-progress.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { computersTable } from '../src/postgres/schema.ts';
import { seedAgent } from './agent-inbox-harness.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';
import { registerTestConnections } from './test-computer-connections.ts';

const makeConnections = registerTestConnections();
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

test('a Computer that starts installing gets no more work, even before its report is stored', async () => {
    const { computerId, serverId } = await seedAgent(connection.db);
    const connections = makeConnections();
    connections.register(computerId, {
        ordinary: true,
        send: () => undefined,
        serverId,
        updatePhase: 'waiting-for-agents',
    });
    expect(connections.isOnline(computerId)).toBe(true);

    const stored = ingestUpdateProgress(connection.db, connections, {
        computerId,
        frame: {
            type: 'update-progress',
            update: {
                activeAgentCount: 0,
                detail: 'Installing Haus Computer 1.1.0.',
                downloadedBytes: null,
                failedPhase: null,
                phase: 'installing',
                targetVersion: '1.1.0',
                totalBytes: null,
                updatedAt: new Date().toISOString(),
            },
        },
        serverId,
    });

    expect(connections.isOnline(computerId)).toBe(false);
    expect(await stored).toBe(true);
    expect(
        await connection.db
            .select({ phase: computersTable.updatePhase })
            .from(computersTable)
            .where(eq(computersTable.id, computerId))
    ).toEqual([{ phase: 'installing' }]);
});
