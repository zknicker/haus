import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0177_agent-issue-subscriptions';

test('0177 keeps people’s subscriptions and holds exactly one person or Agent per row', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-agent-issue-subscriptions-'));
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
        await seedSubscription(database);

        await writeFile(journalPath, through(index + 1));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);

        expect(await database`SELECT issue_id, user_id, agent_id FROM issue_subscriptions`).toEqual(
            [{ agent_id: null, issue_id: 'iss_a', user_id: 'usr_a' }]
        );
        await unchecked(
            database,
            (tx) =>
                tx`INSERT INTO issue_subscriptions (issue_id, server_id, agent_id)
                VALUES ('iss_a', 'srv_a', 'agt_a')`
        );
        expect(
            await refusal(
                unchecked(
                    database,
                    (tx) =>
                        tx`INSERT INTO issue_subscriptions (issue_id, server_id)
                        VALUES ('iss_a', 'srv_a')`
                )
            )
        ).toContain('"issue_subscriptions_subscriber_shape"');
        expect(
            await refusal(
                unchecked(
                    database,
                    (tx) =>
                        tx`INSERT INTO issue_subscriptions (issue_id, server_id, user_id, agent_id)
                        VALUES ('iss_a', 'srv_a', 'usr_b', 'agt_b')`
                )
            )
        ).toContain('"issue_subscriptions_subscriber_shape"');
        expect(
            await refusal(
                unchecked(
                    database,
                    (tx) =>
                        tx`INSERT INTO issue_subscriptions (issue_id, server_id, agent_id)
                        VALUES ('iss_a', 'srv_a', 'agt_a')`
                )
            )
        ).toContain('"issue_subscriptions_agent_key"');
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});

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

async function seedSubscription(database: SQL) {
    await unchecked(database, async (tx) => {
        await tx`INSERT INTO issues (id, server_id, project_id, key_id, number, title, creator_user_id)
            VALUES ('iss_a', 'srv_a', 'cht_a', 'tky_a', 1, 'Rotate the key', 'usr_a')`;
        await tx`INSERT INTO issue_subscriptions (issue_id, server_id, user_id)
            VALUES ('iss_a', 'srv_a', 'usr_a')`;
    });
}
