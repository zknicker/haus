import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0193_gemini-sign-in';

test('0193 keeps every connection and lets only Gemini sign in with Google', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-gemini-sign-in-'));
    const database = new SQL({ max: 1, url: cluster.databaseUrl });
    const add = (id: string, provider: string, authKind: string) =>
        database.begin(async (tx) => {
            await tx`SET LOCAL session_replication_role = replica`;
            await tx`INSERT INTO model_connections (id, server_id, provider, auth_kind, label, position, sealed_credential)
                VALUES (${id}, 'srv_a', ${provider}, ${authKind}, ${id}, 0, '{}'::jsonb)`;
        });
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
        const kept = [
            ['claude', 'setup-token'],
            ['chatgpt', 'oauth'],
            ['xai', 'api-key'],
            ['gemini', 'api-key'],
            ['openrouter', 'api-key'],
        ] as const;
        for (const [provider, authKind] of kept) {
            await add(provider, provider, authKind);
        }
        await expect(add('early', 'gemini', 'antigravity-login')).rejects.toThrow(
            'model_connections_auth_kind'
        );

        await writeFile(journalPath, through(index + 1));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);
        await add('google', 'gemini', 'antigravity-login');
        await expect(add('wrong', 'openrouter', 'antigravity-login')).rejects.toThrow(
            'model_connections_auth_kind'
        );
        const rows = await database`SELECT id, auth_kind FROM model_connections ORDER BY id`;
        expect(
            rows.map((row: { auth_kind: string; id: string }) => [row.id, row.auth_kind])
        ).toEqual(
            [...kept, ['google', 'antigravity-login'] as const].toSorted(([a], [b]) =>
                a.localeCompare(b)
            )
        );
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});
