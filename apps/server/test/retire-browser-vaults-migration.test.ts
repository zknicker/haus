import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0188_retire-browser-vaults';

test('0188 retires cached browser vaults and preserves command status on offline Computers', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-retire-browser-vaults-'));
    const database = new SQL({ max: 1, url: cluster.databaseUrl });
    try {
        await cp(join(import.meta.dir, '../drizzle/postgres'), folder, { recursive: true });
        const journalPath = join(folder, 'meta/_journal.json');
        const journal = JSON.parse(await readFile(journalPath, 'utf8'));
        const index = journal.entries.findIndex(
            (entry: { tag: string }) => entry.tag === migrationTag
        );
        const through = (count: number) =>
            JSON.stringify({ ...journal, entries: journal.entries.slice(0, count) });
        await writeFile(journalPath, through(index));
        await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder);
        await database.begin(async (tx) => {
            await tx`SET LOCAL session_replication_role = replica`;
            await tx`INSERT INTO computers (id,server_id,attached_by_user_id,credential_hash,reported_inventory)
            VALUES ('cmp_0000000000000001','srv_a','usr_a',repeat('a',64),
              '{"runtimes":[],"name":"Mac mini","onePassword":{"vaults":[]},"secrets":{"connected":false,"provider":"1password"}}'::jsonb)`;
        });

        await writeFile(journalPath, through(index + 1));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);

        const [row] =
            await database`select reported_inventory from computers where id='cmp_0000000000000001'`;
        expect(row.reported_inventory).toEqual({
            runtimes: [],
            name: 'Mac mini',
            secrets: { connected: false, provider: '1password' },
        });
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});
