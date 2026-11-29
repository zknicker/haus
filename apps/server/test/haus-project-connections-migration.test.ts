import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

test('0167 replaces Agent connection grants with Project connection grants', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-project-connections-'));
    const database = new SQL({ max: 1, url: cluster.databaseUrl });
    try {
        await cp(join(import.meta.dir, '../drizzle/postgres'), folder, { recursive: true });
        const journalPath = join(folder, 'meta/_journal.json');
        const journal = JSON.parse(await readFile(journalPath, 'utf8'));
        const through = (idx: number) =>
            JSON.stringify({
                ...journal,
                entries: journal.entries.filter((entry: { idx: number }) => entry.idx <= idx),
            });
        await writeFile(journalPath, through(165));
        await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder);
        expect(await tables(database)).toEqual(['agent_mcp_connection_grants']);

        await writeFile(journalPath, through(166));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            '0167_project-connections',
        ]);
        expect(await tables(database)).toEqual(['project_mcp_connection_grants']);
        expect(
            await database`SELECT constraint_name FROM information_schema.table_constraints
                WHERE table_name = 'project_mcp_connection_grants' AND constraint_type = 'FOREIGN KEY'
                ORDER BY constraint_name`
        ).toEqual([
            { constraint_name: 'project_mcp_connection_grants_connection_fk' },
            { constraint_name: 'project_mcp_connection_grants_project_fk' },
        ]);
    } finally {
        await database.close();
        await rm(folder, { force: true, recursive: true });
        await cluster.stop();
    }
});

async function tables(database: SQL) {
    const rows = (await database`SELECT table_name FROM information_schema.tables
        WHERE table_name IN ('agent_mcp_connection_grants', 'project_mcp_connection_grants')
        ORDER BY table_name`) as { table_name: string }[];
    return rows.map((row) => row.table_name);
}
