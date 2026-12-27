import { afterAll, beforeAll, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { readRoutingAgents } from '../src/message-routing/context.ts';
import { readRoutingState } from '../src/message-routing/routing-state.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentsTable,
    channelMembersTable,
    chatMessagesTable,
    chatsTable,
    computersTable,
    serverMembershipsTable,
    serversTable,
    usersTable,
} from '../src/postgres/schema.ts';
import { testAgentHome } from './agent-home.ts';
import { startMigratedDatabase, type TestDatabase } from './postgres-cluster.ts';

let cluster: TestDatabase;
let connection: HausConnection;
const serverId = createOpaqueId('srv');
const techId = createOpaqueId('cht');
const opsId = createOpaqueId('cht');
const zachId = createOpaqueId('usr');
const miraId = createOpaqueId('usr');
const agentIds = { forge: '', sentry: '', zero: '' };
const messageIds: string[] = [];

beforeAll(async () => {
    cluster = await startMigratedDatabase();
    connection = await connectHausDatabase(cluster.databaseUrl);
    const db = connection.db;
    await db.insert(serversTable).values({ displayName: 'Haus', id: serverId, slug: 'routing' });
    for (const userId of [zachId, miraId]) {
        await db.insert(usersTable).values({
            authSubject: createOpaqueId('clk'),
            displayName: userId === zachId ? 'Zach' : 'Mira',
            id: userId,
        });
        await db.insert(serverMembershipsTable).values({
            handle: `human-${randomBytes(4).toString('hex')}`,
            id: createOpaqueId('mem'),
            role: 'owner',
            serverId,
            userId,
        });
    }
    const computerId = createOpaqueId('cmp');
    await db.insert(computersTable).values({
        attachedByUserId: zachId,
        credentialHash: randomBytes(32).toString('hex'),
        id: computerId,
        serverId,
    });
    for (const [chatId, name] of [
        [techId, 'tech'],
        [opsId, 'ops'],
    ]) {
        await db.insert(chatsTable).values({ id: chatId, kind: 'channel', name, serverId });
    }
    const homeProjectId = await testAgentHome(db, serverId);
    for (const [key, chatId] of [
        ['forge', techId],
        ['sentry', techId],
        ['zero', opsId],
    ] as const) {
        const agentId = createOpaqueId('agt');
        agentIds[key] = agentId;
        await db.insert(agentsTable).values({
            computerId,
            desiredModelId: 'fake-model',
            desiredRuntimeId: 'fake',
            displayName: key[0]?.toUpperCase() + key.slice(1),
            handle: `${key}-${randomBytes(4).toString('hex')}`,
            homeProjectId,
            homeTimezone: 'UTC',
            id: agentId,
            serverId,
        });
        await db.insert(channelMembersTable).values({ agentId, chatId, serverId });
    }
    await post({ authorUserId: miraId, content: '@forge which PRs are open?' });
    for (let index = 0; index < 15; index++) {
        if (index === 6) {
            await post({ authorAgentId: agentIds.zero, content: 'SECU-5 needs a code change.' });
        } else if (index === 9) {
            await post({
                authorAgentId: agentIds.sentry,
                content: 'I filed it on the Tech board.',
                replyTo: messageIds[7],
            });
        } else {
            await post({ authorUserId: zachId, content: `Status note ${index}.` });
        }
    }
    await post({
        authorAgentId: agentIds.forge,
        content: 'Two: #41 and #44.',
        replyTo: messageIds[0],
    });
});

afterAll(async () => {
    await connection?.close();
    await cluster?.stop();
});

test('history carries inline reply targets, inside and outside the window', async () => {
    const state = await readState();
    expect(state.history.map((entry) => entry.id)).toEqual(messageIds.slice(1));
    expect(state.history.at(-1)).toMatchObject({
        authorId: agentIds.forge,
        replyTo: { messageId: messageIds[0], authorId: miraId },
    });
    expect(state.history.find((entry) => entry.id === messageIds[10])?.replyTo).toEqual({
        messageId: messageIds[7],
        authorId: agentIds.zero,
    });
    expect(state.history.filter((entry) => 'replyTo' in entry)).toHaveLength(2);
});

test('every history and reply-target author is a participant; only home Captains are eligible', async () => {
    const state = await readState();
    const participants = new Map(state.channel.participants.map((row) => [row.id, row]));
    const authors = state.history.flatMap((entry) => [
        entry.authorId,
        ...(entry.replyTo ? [entry.replyTo.authorId] : []),
    ]);
    expect(authors.filter((id) => !participants.has(id))).toEqual([]);
    expect(participants.get(agentIds.zero)).toMatchObject({ kind: 'agent', name: 'Zero' });
    expect(participants.get(miraId)).toMatchObject({ kind: 'human', name: 'Mira' });
    expect(state.eligibleAgentIds).toEqual([agentIds.forge, agentIds.sentry].sort());
});

async function readState() {
    const agents = await readRoutingAgents(connection.db, serverId, techId);
    const state = await readRoutingState(connection.db, {
        serverId,
        chatId: techId,
        sequence: messageIds.length,
        authorId: zachId,
        content: 'Which PRs?',
        agents,
        eligibleAgentIds: agents.map((agent) => agent.id),
    });
    if (!state) {
        throw new Error('Routing state was not built.');
    }
    return state;
}

async function post(message: {
    authorAgentId?: string;
    authorUserId?: string;
    content: string;
    replyTo?: string;
}) {
    const id = createOpaqueId('msg');
    await connection.db.insert(chatMessagesTable).values({
        authorAgentId: message.authorAgentId,
        authorUserId: message.authorUserId,
        chatId: techId,
        content: message.content,
        id,
        nonce: createOpaqueId('nonce'),
        replyRootMessageId: message.replyTo,
        replyToMessageId: message.replyTo,
        sequence: messageIds.length + 1,
        serverId,
    });
    messageIds.push(id);
}
