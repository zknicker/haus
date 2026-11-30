import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0169_device-repos-folder';
const computerId = 'cmp_aaaaaaaaaaaaaaaa';

test('0169 gives every Device the default Repos folder and accepts only absolute chosen folders', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-device-repos-folder-'));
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
        await seedComputer(database);

        await writeFile(journalPath, through(index + 1));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);

        expect(await database`SELECT id, repos_folder FROM computers`).toEqual([
            { id: computerId, repos_folder: null },
        ]);
        expect(
            await refusal(
                database`UPDATE computers SET repos_folder = 'code/repos' WHERE id = ${computerId}`
            )
        ).toContain('"computers_repos_folder_shape"');
        await database`UPDATE computers SET repos_folder = '/Volumes/code' WHERE id = ${computerId}`;
        expect(await database`SELECT repos_folder FROM computers`).toEqual([
            { repos_folder: '/Volumes/code' },
        ]);
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});

function refusal(query: PromiseLike<unknown>) {
    return query.then(
        () => 'accepted',
        (cause: Error) => cause.message
    );
}

async function seedComputer(database: SQL) {
    await database.begin(async (tx) => {
        await tx`SET LOCAL session_replication_role = replica`;
        await tx`INSERT INTO servers (id, slug, display_name) VALUES ('srv_a', 'a', 'A')`;
        await tx`INSERT INTO computers (id, server_id, attached_by_user_id, credential_hash)
            VALUES (${computerId}, 'srv_a', 'usr_a', ${'a'.repeat(64)})`;
    });
}
