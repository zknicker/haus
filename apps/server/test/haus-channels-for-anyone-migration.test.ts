import { expect, test } from 'bun:test';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { SQL } from 'bun';
import { migrateHausDatabase } from '../src/postgres/migrations.ts';
import { startEmptyDatabase } from './postgres-cluster.ts';

const migrationTag = '0194_channels-for-anyone';

test('0194 splits each Project from its channel and keeps who was in it', async () => {
    const cluster = await startEmptyDatabase();
    const folder = await mkdtemp(join(tmpdir(), 'haus-channels-'));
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
        await seedProjectChannels(database);

        await writeFile(journalPath, through(index + 1));
        expect(await migrateHausDatabase(cluster.databaseUrl, 'haus', 'haus', folder)).toEqual([
            migrationTag,
        ]);

        expect(
            await database`SELECT id, name, color, icon, description, archived_by_user_id,
                archived_at IS NOT NULL AS archived FROM projects ORDER BY id`
        ).toEqual([
            {
                archived: true,
                archived_by_user_id: 'usr_ada',
                color: null,
                description: null,
                icon: null,
                id: 'cht_old',
                name: 'old',
            },
            {
                archived: false,
                archived_by_user_id: null,
                color: 'violet',
                description: 'Builds the product',
                icon: 'RocketIcon',
                id: 'cht_tech',
                name: 'Tech',
            },
        ]);
        expect(
            await database`SELECT id, kind, name, archived_at IS NOT NULL AS archived,
                last_message_sequence FROM chats ORDER BY id`
        ).toEqual([
            {
                archived: false,
                id: 'cht_all',
                kind: 'channel',
                last_message_sequence: 0,
                name: 'all',
            },
            {
                archived: true,
                id: 'cht_old',
                kind: 'channel',
                last_message_sequence: 0,
                name: 'old',
            },
            { archived: false, id: 'cht_task', kind: 'task', last_message_sequence: 0, name: null },
            {
                archived: false,
                id: 'cht_tech',
                kind: 'channel',
                last_message_sequence: 1,
                name: 'Tech',
            },
        ]);
        expect(
            await database`SELECT chat_id, coalesce(user_id, agent_id) AS member
                FROM channel_members ORDER BY chat_id, member`
        ).toEqual([
            { chat_id: 'cht_all', member: 'agt_ada' },
            { chat_id: 'cht_all', member: 'agt_bob' },
            { chat_id: 'cht_all', member: 'usr_ada' },
            { chat_id: 'cht_old', member: 'agt_bob' },
            { chat_id: 'cht_old', member: 'usr_ada' },
            { chat_id: 'cht_tech', member: 'agt_ada' },
            { chat_id: 'cht_tech', member: 'usr_ada' },
        ]);
        expect(
            await database`SELECT dedupe_key, content::jsonb AS content
                FROM agent_inbox ORDER BY dedupe_key`
        ).toEqual([
            { content: { code: 'TECH-1', pickup: true }, dedupe_key: 'forge-pickup:iss_a:1' },
            { content: { code: 'TECH-2' }, dedupe_key: 'issue-assign:iss_b:1' },
        ]);
        expect(await database`SELECT id, project_id, chat_id FROM tasks`).toEqual([
            { chat_id: 'cht_task', id: 'tsk_a', project_id: 'cht_tech' },
        ]);

        expect(
            await refusal(
                database`UPDATE agents SET home_project_id = 'cht_all' WHERE id = 'agt_ada'`
            )
        ).toContain('agents_home_project_fk');
        expect(
            await refusal(database`INSERT INTO chats (id, server_id, kind, name)
                VALUES ('cht_dupe', 'srv_a', 'channel', 'tech')`)
        ).toContain('chats_server_channel_name_key');
        expect(
            await refusal(database`UPDATE chats SET archived_at = now() WHERE id = 'cht_tech'`)
        ).toContain('chats_archive_shape');
        await database`INSERT INTO chat_messages
            (id, server_id, chat_id, author_user_id, content, nonce, sequence)
            VALUES ('msg_ask', 'srv_a', 'cht_all', 'usr_ada', 'Is 2 free?', 'n-ask', 1),
                ('msg_post', 'srv_a', 'cht_tech', 'usr_ada', 'Asking here', 'n-post', 2)`;
        await database`INSERT INTO message_causes
            (message_id, server_id, kind, attribution, asked_chat_id, asked_message_id)
            VALUES ('msg_post', 'srv_a', 'message', 'inferred', 'cht_all', 'msg_ask')`;
        expect(
            await refusal(database`INSERT INTO message_causes
                (message_id, server_id, kind, attribution, trigger_id, trigger_fire_id)
                VALUES ('msg_ask', 'srv_a', 'trigger_fire', 'explicit', 'trg_a', 'trf_a')`)
        ).toContain('message_causes_shape');
        await database`UPDATE chats SET archived_at = now(), archived_by_agent_id = 'agt_ada'
            WHERE id = 'cht_tech'`;
        await database`DELETE FROM chats WHERE id = 'cht_tech'`;
        expect(await database`SELECT id FROM projects ORDER BY id`).toEqual([
            { id: 'cht_old' },
            { id: 'cht_tech' },
        ]);
    } finally {
        await database.close();
        await cluster.stop();
        await rm(folder, { force: true, recursive: true });
    }
});

async function refusal(query: PromiseLike<unknown>) {
    try {
        await query;
    } catch (error) {
        return String(error);
    }
    throw new Error('Postgres accepted a row it must refuse.');
}

async function seedProjectChannels(database: SQL) {
    await database.begin(async (tx) => {
        await tx`SET LOCAL session_replication_role = replica`;
        await tx`INSERT INTO servers (id, slug, display_name) VALUES ('srv_a', 'a', 'A')`;
        await tx`INSERT INTO users (id, auth_subject)
            VALUES ('usr_ada', 'subject-ada'), ('usr_gone', 'subject-gone')`;
        await tx`INSERT INTO server_memberships (id, server_id, user_id, role, revoked_at)
            VALUES ('mem_a', 'srv_a', 'usr_ada', 'owner', null),
                ('mem_gone', 'srv_a', 'usr_gone', 'member', now())`;
        await tx`INSERT INTO task_keys (id, server_id, key, next_number)
            VALUES ('tky_tech', 'srv_a', 'TECH', 1), ('tky_old', 'srv_a', 'OLD', 1)`;
        await tx`INSERT INTO chats (id, server_id, kind, name, is_all, color, icon, description,
                archived_at, archived_by_user_id, last_message_sequence)
            VALUES
                ('cht_all', 'srv_a', 'channel', 'all', true, null, null, 'Everyone', null, null, 0),
                ('cht_tech', 'srv_a', 'channel', 'Tech', false, 'violet', 'RocketIcon',
                    'Builds the product', null, null, 1),
                ('cht_old', 'srv_a', 'channel', 'old', false, null, null, null, now(), 'usr_ada', 0)`;
        await tx`INSERT INTO projects (chat_id, server_id, task_key_id)
            VALUES ('cht_tech', 'srv_a', 'tky_tech'), ('cht_old', 'srv_a', 'tky_old')`;
        await tx`INSERT INTO channel_participants (server_id, chat_id, user_id)
            VALUES ('srv_a', 'cht_all', 'usr_ada'), ('srv_a', 'cht_tech', 'usr_ada'),
                ('srv_a', 'cht_old', 'usr_ada'), ('srv_a', 'cht_tech', 'usr_gone')`;
        await tx`INSERT INTO chats (id, server_id, kind, parent_chat_id, parent_chat_kind)
            VALUES ('cht_task', 'srv_a', 'task', 'cht_tech', 'channel')`;
        await tx`INSERT INTO tasks (id, server_id, short_id, title, project_id, chat_id, created_by_user_id)
            VALUES ('tsk_a', 'srv_a', 'abcd2345', 'Ship it', 'cht_tech', 'cht_task', 'usr_ada')`;
        await tx`INSERT INTO agents (id, server_id, display_name, handle, home_timezone, kind,
                home_project_id, retired_at)
            VALUES
                ('agt_ada', 'srv_a', 'Ada', 'ada', 'UTC', 'captain', 'cht_tech', null),
                ('agt_bob', 'srv_a', 'Bob', 'bob', 'UTC', 'captain', 'cht_old', null),
                ('agt_gone', 'srv_a', 'Gone', 'gone', 'UTC', 'captain', 'cht_tech', now()),
                ('agt_task', 'srv_a', 'Task', 'task-1', 'UTC', 'task', null, null)`;
        await tx`INSERT INTO agent_inbox (id, server_id, agent_id, dedupe_key, source, content)
            VALUES
                ('inb_aaaaaaaaaaaaaaaa', 'srv_a', 'agt_ada', 'forge-pickup:iss_a:1', 'issue_assignment',
                    '{"code":"TECH-1","pickup":{"channelId":"cht_tech","channelName":"Tech"}}'),
                ('inb_bbbbbbbbbbbbbbbb', 'srv_a', 'agt_ada', 'issue-assign:iss_b:1', 'issue_assignment',
                    '{"code":"TECH-2"}')`;
    });
}
