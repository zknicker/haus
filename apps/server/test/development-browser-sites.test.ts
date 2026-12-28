import { afterAll, beforeAll, expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { seedDevelopmentBrowserSites } from '../src/development/seed-browser-sites.ts';
import { findDevelopmentComputer } from '../src/development/seed-computer-attachment.ts';
import { seedDevelopmentServer } from '../src/development/seed-server.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { browserRoutesTable, usersTable } from '../src/postgres/schema.ts';
import { browserRoutes } from '../src/server-browser/browser-target.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;
let serverId: string;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    const userId = 'usr_dev_browser_sites';
    await connection.db
        .insert(usersTable)
        .values({ authSubject: 'test:dev-browser-sites', id: userId });
    serverId = (await seedDevelopmentServer(connection.db, userId)).id;
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test('restricts two sites to the seeded device', async () => {
    const computer = await findDevelopmentComputer(connection.db, serverId);
    expect(await browserRoutes(connection.db, serverId)).toEqual([
        { computerId: computer?.id ?? '', domain: 'linkedin.com' },
        { computerId: computer?.id ?? '', domain: 'mail.google.com' },
    ]);
});

test('leaves the sites a developer kept alone', async () => {
    await connection.db
        .delete(browserRoutesTable)
        .where(eq(browserRoutesTable.domain, 'linkedin.com'));
    await seedDevelopmentBrowserSites(connection.db, { serverId });
    const kept = await browserRoutes(connection.db, serverId);
    expect(kept.map((rule) => rule.domain)).toEqual(['mail.google.com']);
});
