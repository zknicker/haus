import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq, sql } from 'drizzle-orm';
import { openAttachmentRoot } from '../src/attachments/attachment-root.ts';
import { readMessageCauses } from '../src/automations/message-cause-read.ts';
import { developmentArtifactFiles } from '../src/development/seed-artifact-files.ts';
import { seedDevelopmentServer } from '../src/development/seed-server.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import {
    agentsTable,
    attachmentsTable,
    avatarsTable,
    captainChatMembersTable,
    chatMessagesTable,
    chatsTable,
    computersTable,
    mcpConnectionsTable,
    messageClaimsTable,
    projectsTable,
    serversTable,
    taskFollowsTable,
    taskKeysTable,
    taskMessageLinksTable,
    taskPullRequestsTable,
    tasksTable,
    usersTable,
} from '../src/postgres/schema.ts';
import { makeServerRuntime } from '../src/server-runtime.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;
const runtime = makeServerRuntime();

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
    await runtime.dispose();
});

test('creates one idempotent Server-owned demo workspace', async () => {
    const computerDataRoot = await mkdtemp(join(tmpdir(), 'haus-dev-computer-'));
    const attachmentRoot = await openAttachmentRoot(join(computerDataRoot, 'attachments'), runtime);
    const options = {
        attachmentRoot,
        computerDataRoot,
        serverOrigin: 'http://127.0.0.1:43210',
    };
    const userId = 'usr_dev_bootstrap';
    await connection.db.insert(usersTable).values({
        authSubject: 'test:dev-bootstrap',
        id: userId,
    });
    const first = await seedDevelopmentServer(connection.db, userId, options);
    const seededMessages = await connection.db
        .select({ id: chatMessagesTable.id })
        .from(chatMessagesTable);
    expect(seededMessages).toHaveLength(104);
    const second = await seedDevelopmentServer(connection.db, userId, options);

    expect(second).toEqual(first);
    expect(await connection.db.select().from(serversTable)).toHaveLength(1);
    expect(await connection.db.select().from(computersTable)).toHaveLength(1);
    const agents = (await connection.db.select().from(agentsTable)).filter(
        (agent) => agent.kind === 'captain'
    );
    expect(agents).toHaveLength(2);
    const captainChats = await connection.db
        .select()
        .from(chatsTable)
        .where(eq(chatsTable.kind, 'captain'));
    expect(captainChats.map((chat) => chat.captainAgentId).sort()).toEqual(
        agents.map((agent) => agent.id).sort()
    );
    expect(
        await connection.db
            .select({ userId: captainChatMembersTable.userId })
            .from(captainChatMembersTable)
    ).toEqual([{ userId }, { userId }]);
    expect(await connection.db.select().from(chatsTable)).toHaveLength(27);
    const reseededMessages = await connection.db
        .select({ id: chatMessagesTable.id })
        .from(chatMessagesTable);
    expect(reseededMessages.map(({ id }) => id).sort()).toEqual(
        seededMessages.map(({ id }) => id).sort()
    );
    const [seededAttachment] = await connection.db.select().from(attachmentsTable);
    expect(seededAttachment).toMatchObject({
        byteSize: 163_552,
        filename: 'cove-avatar-experiment.png',
        mediaType: 'image/png',
        messagePosition: 0,
        serverId: first.id,
        sha256: 'f7a623712e1befb23972019a63df7f3fb5c7e890779031ccc29160fa88442d94',
        state: 'ready',
    });
    if (!seededAttachment) {
        throw new Error('Expected the development image attachment to exist.');
    }
    const attachmentFile = await attachmentRoot.openObject(first.id, seededAttachment.id);
    const attachmentBytes = await attachmentFile.readFile();
    await attachmentFile.close();
    expect(attachmentBytes.byteLength).toBe(163_552);
    expect(createHash('sha256').update(attachmentBytes).digest('hex')).toBe(
        seededAttachment.sha256
    );
    const blippyComputerId = agents.find((agent) => agent.handle === 'blippy')?.computerId;
    const computerAttachment = JSON.parse(
        await readFile(join(computerDataRoot, 'servers', first.id, 'attachment.json'), 'utf8')
    ) as { computerId: string; serverOrigin: string };
    expect(computerAttachment).toMatchObject({
        computerId: blippyComputerId,
        serverOrigin: 'http://127.0.0.1:43210',
    });
    const blippy = agents.find((agent) => agent.handle === 'blippy');
    const product = (await connection.db.select().from(chatsTable)).find(
        (chat) => chat.name === 'product'
    );
    const artifactMessages = (await connection.db.select().from(chatMessagesTable)).filter(
        (message) => message.nonce === 'dev-artifact-tabs'
    );
    expect(artifactMessages).toMatchObject([
        { authorAgentId: blippy?.id, chatId: product?.id, sequence: 3 },
    ]);
    expect(artifactMessages[0]?.content).toContain(
        `haus://workspace/${developmentArtifactFiles.notes.path}`
    );
    expect(artifactMessages[0]?.content).toContain('```page');
    expect(product?.lastMessageSequence).toBe(
        Math.max(
            ...(await connection.db.select().from(chatMessagesTable))
                .filter((message) => message.chatId === product?.id)
                .map((message) => message.sequence)
        )
    );
    const workspace = join(
        computerDataRoot,
        'servers',
        first.id,
        'agents',
        blippy?.id ?? '',
        'workspace'
    );
    for (const file of Object.values(developmentArtifactFiles)) {
        expect(await readFile(join(workspace, file.path), 'utf8')).toBe(file.content);
    }
    await rm(computerDataRoot, { force: true, recursive: true });
});

test('seeds a demo workspace an operator can actually look at', async () => {
    const agents = (await connection.db.select().from(agentsTable)).filter(
        (agent) => agent.kind === 'captain'
    );
    const claims = await connection.db.select().from(messageClaimsTable);
    const users = await connection.db.select().from(usersTable);

    expect(agents.every((agent) => agent.createdByUserId !== null)).toBe(true);
    expect(agents.map((agent) => agent.displayName).sort()).toEqual(['Blippy', 'Tiny']);
    expect(
        (await connection.db.select().from(chatsTable)).some(
            (chat) => chat.name === 'onboarding-owner'
        )
    ).toBe(false);

    expect(agents.every((agent) => agent.avatarId !== null)).toBe(true);
    expect(users.every((user) => user.avatarId !== null)).toBe(true);
    expect(await connection.db.select().from(avatarsTable)).toHaveLength(3);

    const allChannelId = (await connection.db.select().from(chatsTable)).find(
        (chat) => chat.name === 'all'
    )?.id;
    const messages = await connection.db.select().from(chatMessagesTable);
    const planReplies = messages.filter(
        (message) => message.chatId === allChannelId && message.replyToMessageId !== null
    );
    expect(planReplies).toHaveLength(3);
    expect(new Set(planReplies.map((message) => message.replyRootMessageId)).size).toBe(1);
    const follows = await connection.db.select().from(taskFollowsTable);
    const tasks = await connection.db.select().from(tasksTable);
    const links = await connection.db.select().from(taskMessageLinksTable);
    expect(tasks).toHaveLength(17);
    expect(
        tasks
            .filter((task) => task.archivedAt !== null)
            .map((task) => task.title)
            .sort()
    ).toEqual([
        'Keep the Issues board scroll position on refresh',
        'Move Reminders onto the new scheduler',
        'Write the onboarding welcome copy',
    ]);
    expect(tasks.every((task) => task.chatId !== null)).toBe(true);
    const crewAuthors = await connection.db
        .select({ authorAgentId: chatMessagesTable.authorAgentId, taskAgentId: tasksTable.agentId })
        .from(chatMessagesTable)
        .innerJoin(tasksTable, eq(tasksTable.chatId, chatMessagesTable.chatId))
        .where(eq(tasksTable.title, 'Ship the avatar upload flow end to end'));
    expect(
        crewAuthors
            .filter((row) => row.authorAgentId !== null)
            .every((row) => row.authorAgentId === row.taskAgentId)
    ).toBe(true);
    expect(new Set(tasks.map((task) => task.shortId)).size).toBe(17);
    expect(links).toEqual([]);
    const ledger = await connection.db.select().from(taskKeysTable);
    expect(ledger.map((entry) => `${entry.key}:${entry.nextNumber}`).sort()).toEqual(['GEN:23']);
    const projects = await connection.db.select().from(projectsTable);
    expect(projects).toMatchObject([{ color: 'sky', icon: 'Telescope01Icon', name: 'product' }]);
    const productId = projects[0]?.id;
    expect(agents.every((agent) => agent.homeProjectId === productId)).toBe(true);
    expect(tasks.every((task) => task.projectId === productId)).toBe(true);
    const followed = new Set(follows.map((follow) => follow.taskChatId));
    const followedTitles = tasks.filter((task) => followed.has(task.chatId ?? ''));
    expect(followedTitles.map((task) => task.title)).toEqual(
        expect.arrayContaining([
            'Fix the sticky sidebar unread badge',
            'Pick the upload size cap',
            'Ship the avatar upload flow end to end',
            'Write the onboarding welcome copy',
        ])
    );
    const open = tasks.find((task) => task.title === 'Ship the avatar upload flow end to end');
    expect(messages.filter((message) => message.chatId === open?.chatId)).toHaveLength(4);
    expect(await connection.db.select().from(taskPullRequestsTable)).toContainEqual(
        expect.objectContaining({ number: 512, repository: 'zknicker/haus', taskId: open?.id })
    );

    expect(claims).toHaveLength(11);
    const [allChannel] = (await connection.db.select().from(chatsTable)).filter(
        (chat) => chat.name === 'all'
    );
    expect(allChannel?.lastClaimNumber).toBe(
        Math.max(
            ...claims.filter((claim) => claim.chatId === allChannelId).map((claim) => claim.number)
        )
    );
    expect(
        claims
            .filter((claim) => claim.chatId === allChannelId)
            .map((claim) => claim.status)
            .sort()
    ).toEqual(['in_progress']);
    expect(claims.every((claim) => claim.assigneeAgentId !== null)).toBe(true);

    expect(await connection.db.select().from(mcpConnectionsTable)).toHaveLength(1);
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
