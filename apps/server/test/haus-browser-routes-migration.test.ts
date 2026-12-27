import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0197_server-browser-routes';

test('0197 combines domains per Server and refuses conflicting devices without dropping rules', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-routes-'));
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
            await tx`INSERT INTO servers (id, slug, display_name) VALUES ('srv_a','a','A'), ('srv_b','b','B')`;
            await tx`INSERT INTO browser_routes (agent_id, server_id, computer_id, domains)
                VALUES ('agt_a','srv_a','cmp_a',ARRAY['etsy.com','example.org']),
                ('agt_b','srv_a','cmp_b',ARRAY['etsy.com','example.net']),
                ('agt_c','srv_b','cmp_c',ARRAY['example.org'])`;
        });
        await writeFile(journalPath, through(index + 1));
        await expect(
            migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)
        ).rejects.toThrow();
        expect(await database`SELECT agent_id FROM browser_routes`).toHaveLength(3);
        await database`UPDATE browser_routes SET computer_id='cmp_a' WHERE agent_id='agt_b'`;
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);
        expect(await database`SELECT * FROM browser_routes ORDER BY server_id`).toEqual([
            {
                server_id: 'srv_a',
                computer_id: 'cmp_a',
                domains: ['etsy.com', 'example.net', 'example.org'],
            },
            { server_id: 'srv_b', computer_id: 'cmp_c', domains: ['example.org'] },
        ]);
        const sites = journal.entries.findIndex(
            (entry: { tag: string }) => entry.tag === '0199_site-devices'
        );
        await writeFile(journalPath, through(sites));
        await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder);
        await writeFile(journalPath, through(sites + 1));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            '0199_site-devices',
        ]);
        expect(await database`select * from browser_routes order by server_id,domain`).toEqual([
            { server_id: 'srv_a', computer_id: 'cmp_a', domain: 'etsy.com' },
            { server_id: 'srv_a', computer_id: 'cmp_a', domain: 'example.net' },
            { server_id: 'srv_a', computer_id: 'cmp_a', domain: 'example.org' },
            { server_id: 'srv_b', computer_id: 'cmp_c', domain: 'example.org' },
        ]);
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});
