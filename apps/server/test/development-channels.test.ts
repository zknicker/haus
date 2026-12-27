import { afterAll, beforeAll, expect, test } from 'bun:test';
import { sql } from 'drizzle-orm';
import { readMessageCauses } from '../src/automations/message-cause-read.ts';
import { seedDevelopmentServer } from '../src/development/seed-server.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { chatMessagesTable, chatsTable, usersTable } from '../src/postgres/schema.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    const userId = 'usr_dev_channels';
    await connection.db.insert(usersTable).values({ authSubject: 'test:dev-channels', id: userId });
    await seedDevelopmentServer(connection.db, userId);
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test('seeds joined, archived, unjoined and empty channels, and a question two Captains settle', async () => {
    const channels = (await connection.db.execute(sql`
        select chat.name, chat.archived_at is not null as archived,
            chat.last_message_sequence as messages,
            coalesce(array_agg(agent.handle order by agent.handle)
                filter (where agent.id is not null), '{}') as captains,
            bool_or(member.user_id is not null) as joined
        from chats chat
        join channel_members member on member.chat_id = chat.id
        left join agents agent on agent.id = member.agent_id
        where chat.name in ('backup-move', 'design-review', 'launch-week', 'release-check')
        group by chat.id
        order by chat.name
    `)) as unknown;
    expect(channels).toEqual([
        {
            archived: false,
            captains: ['blippy', 'tiny'],
            joined: false,
            messages: 2,
            name: 'backup-move',
        },
        { archived: false, captains: [], joined: true, messages: 0, name: 'design-review' },
        {
            archived: true,
            captains: ['blippy', 'tiny'],
            joined: true,
            messages: 3,
            name: 'launch-week',
        },
        {
            archived: false,
            captains: ['blippy', 'tiny'],
            joined: true,
            messages: 4,
            name: 'release-check',
        },
    ]);

    const links = (await connection.db.execute(sql`
        select post.nonce as post, asked.nonce as asked, asked_chat.kind as asked_in
        from message_causes cause
        join chat_messages post on post.id = cause.message_id
        join chat_messages asked on asked.id = cause.asked_message_id
        join chats asked_chat on asked_chat.id = cause.asked_chat_id
        where cause.kind = 'message'
        order by post.sequence
    `)) as unknown;
    expect(links).toEqual([
        { asked: 'dev-channels-asked', asked_in: 'captain', post: 'dev-channels-question' },
        { asked: 'dev-channels-question', asked_in: 'channel', post: 'dev-channels-doubt' },
    ]);
});

test('seeds #automations with live, archived, and replying automation causes', async () => {
    const chats = await connection.db.select().from(chatsTable);
    const channel = chats.find((chat) => chat.name === 'automations');
    expect(channel).toBeDefined();
    const messages = (await connection.db.select().from(chatMessagesTable))
        .filter((message) => message.chatId === channel?.id)
        .sort((left, right) => left.sequence - right.sequence);
    const causes = await readMessageCauses(
        connection.db,
        channel?.serverId ?? '',
        messages.map((message) => message.id)
    );

    const caused = messages.flatMap((message) => {
        const cause = causes.get(message.id);
        return cause
            ? [{ kind: cause.kind, live: cause.live !== null, reply: message.replyToMessageId }]
            : [];
    });
    expect(caused.map(({ kind, live }) => [kind, live])).toEqual([
        ['reminder', true],
        ['reminder', true],
        ['trigger', true],
        ['reminder', false],
    ]);
    const reminderCauses = [...causes.values()].filter((cause) => cause.kind === 'reminder');
    expect(reminderCauses.map((cause) => cause.title).sort()).toEqual([
        'Monday Release Checklist',
        'Review Queue Check',
        'Stale Channel Cleanup',
    ]);
    expect(reminderCauses.every((cause) => (cause.description?.length ?? 0) > 30)).toBe(true);
    expect(caused.filter((cause) => cause.reply !== null)).toHaveLength(1);
    expect(
        messages.filter((message) => message.replyToMessageId && !causes.has(message.id))
    ).toHaveLength(1);
});
