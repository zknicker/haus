import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0190_issue-origin';

test('0190 keeps Issues without an origin, and an origin goes when its message does', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-issue-origin-'));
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
        await seedIssue(database);

        await writeFile(journalPath, through(index + 1));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);

        expect(await origins(database)).toEqual([
            { id: 'iss_a', origin_chat_id: null, origin_message_id: null },
        ]);
        expect(
            await refusal(database`UPDATE issues SET origin_chat_id = 'cht_a' WHERE id = 'iss_a'`)
        ).toContain('"issues_origin_shape"');
        await unchecked(
            database,
            (tx) =>
                tx`UPDATE issues SET origin_chat_id = 'cht_a', origin_message_id = 'msg_a'
                WHERE id = 'iss_a'`
        );
        expect(await origins(database)).toEqual([
            { id: 'iss_a', origin_chat_id: 'cht_a', origin_message_id: 'msg_a' },
        ]);
        await database`DELETE FROM chat_messages WHERE id = 'msg_a'`;
        expect(await origins(database)).toEqual([
            { id: 'iss_a', origin_chat_id: null, origin_message_id: null },
        ]);
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});

async function origins(database: SQL) {
    return await database`SELECT id, origin_chat_id, origin_message_id FROM issues`;
}

function unchecked(database: SQL, write: (tx: SQL) => PromiseLike<unknown>) {
    return database.begin(async (tx) => {
        await tx`SET LOCAL session_replication_role = replica`;
        await write(tx);
    });
}

function refusal(query: PromiseLike<unknown>) {
    return query.then(
        () => 'accepted',
        (cause: Error) => cause.message
    );
}

async function seedIssue(database: SQL) {
    await unchecked(database, async (tx) => {
        await tx`INSERT INTO chat_messages (id, server_id, chat_id, sequence, author_user_id, content, nonce)
            VALUES ('msg_a', 'srv_a', 'cht_a', 1, 'usr_a', 'Do refunds retry?', 'non_a')`;
        await tx`INSERT INTO issues (id, server_id, project_id, key_id, number, title, creator_user_id)
            VALUES ('iss_a', 'srv_a', 'cht_a', 'tky_a', 1, 'Rotate the key', 'usr_a')`;
    });
}
