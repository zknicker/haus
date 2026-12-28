import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0200_drop-xai-openrouter';

test('0200 refuses to run over a Grok or OpenRouter row, then keeps every other connection', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-drop-providers-'));
    const database = new SQL({ max: 1, url: cluster.databaseUrl });
    const add = (id: string, provider: string, authKind: string) =>
        database.begin(async (tx) => {
            await tx`SET LOCAL session_replication_role = replica`;
            await tx`INSERT INTO model_connections (id, server_id, provider, auth_kind, label, position, sealed_credential)
                VALUES (${id}, 'srv_a', ${provider}, ${authKind}, ${id}, 0, '{}'::jsonb)`;
        });
    const ids = async () => {
        const rows = await database`SELECT id FROM model_connections ORDER BY id`;
        return rows.map((row: { id: string }) => row.id);
    };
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
        await add('claude', 'claude', 'setup-token');
        await add('google', 'gemini', 'antigravity-login');
        await add('gemini-key', 'gemini', 'api-key');
        await add('openai-key', 'chatgpt', 'api-key');
        await add('plan', 'chatgpt', 'oauth');
        await writeFile(journalPath, through(index + 1));

        for (const provider of ['openrouter', 'xai']) {
            await add('leftover', provider, 'api-key');
            await expect(
                migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)
            ).rejects.toThrow();
            expect(await ids()).toContain('leftover');
            await database`DELETE FROM model_connections WHERE id = 'leftover'`;
        }

        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);
        expect(await ids()).toEqual(['claude', 'gemini-key', 'google', 'openai-key', 'plan']);
        for (const provider of ['openrouter', 'xai']) {
            await expect(add('late', provider, 'api-key')).rejects.toThrow(
                'violates check constraint'
            );
        }
        await expect(add('late', 'claude', 'api-key')).rejects.toThrow(
            'model_connections_auth_kind'
        );
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});
