import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0168_device-access';

test('0168 makes every Device Private, keeps computer use, and drops the per-Captain list', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-device-access-'));
    const database = new SQL({ max: 1, url: cluster.databaseUrl });
    try {
        await cp(join(import.meta.dir, '../drizzle/postgres'), folder, { recursive: true });
        const journalPath = join(folder, 'meta/_journal.json');
        const journal = JSON.parse(await readFile(journalPath, 'utf8'));
        const index = journal.entries.findIndex(
            (entry: { tag: string }) => entry.tag === migrationTag
        );
        await writeFile(
            journalPath,
            JSON.stringify({ ...journal, entries: journal.entries.slice(0, index) })
        );
        await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder);
        await seedDevices(database);

        await writeFile(
            journalPath,
            JSON.stringify({ ...journal, entries: journal.entries.slice(0, index + 1) })
        );
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);

        expect(
            await database`
                SELECT id, agent_access_scope AS scope, computer_use_enabled AS enabled
                FROM computers ORDER BY id COLLATE "C"`
        ).toEqual([
            { enabled: true, id: 'cmp_everyone00000000', scope: 'private' },
            { enabled: false, id: 'cmp_selected00000000', scope: 'private' },
        ]);
        expect(
            await database`SELECT to_regclass('public.computer_agent_access')::text AS grants`
        ).toEqual([{ grants: null }]);
        const refused = await database`
            UPDATE computers SET agent_access_scope = 'all' WHERE id = 'cmp_everyone00000000'`.then(
            () => '',
            (error: Error) => error.message
        );
        expect(refused).toContain('computers_agent_access_scope');
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});

async function seedDevices(database: SQL) {
    await database.begin(async (tx) => {
        await tx`SET LOCAL session_replication_role = replica`;
        await tx`INSERT INTO servers (id, slug, display_name) VALUES ('srv_a', 'a', 'A')`;
        await tx`INSERT INTO computers (id, server_id, attached_by_user_id, credential_hash,
                computer_use_enabled, agent_access_scope)
            VALUES
                ('cmp_everyone00000000', 'srv_a', 'user_a', repeat('a', 64), true, 'all'),
                ('cmp_selected00000000', 'srv_a', 'user_a', repeat('b', 64), false, 'selected')`;
        await tx`INSERT INTO computer_agent_access (server_id, computer_id, agent_id, granted_by_user_id)
            VALUES ('srv_a', 'cmp_selected00000000', 'agt_cove', 'user_a')`;
    });
}
