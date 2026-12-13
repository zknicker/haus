import { afterEach } from 'bun:test';
import { rm } from 'node:fs/promises';
import { eq } from 'drizzle-orm';
import type { HausConnection } from '../src/postgres/connection.ts';
import {
    agentsTable,
    chatMessagesTable,
    chatsTable,
    computersTable,
    remindersTable,
    serverMembershipsTable,
    serversTable,
    usersTable,
} from '../src/postgres/schema.ts';
import { testAgentHome } from './agent-home.ts';
import type { TestDatabase } from './postgres-cluster.ts';

interface SuiteState {
    cluster: TestDatabase | null;
    connection: HausConnection | null;
    attachmentRoot: string | null;
}

export const suiteState: SuiteState = {
    cluster: null,
    connection: null,
    attachmentRoot: null,
} as SuiteState;

export const appOrigin = 'https://app.haus.test';

export const dueAt = new Date('2026-07-26T13:00:00.000Z');

export const now = new Date('2026-07-26T14:00:00.000Z');

export async function seedOverdueReminder(haus: HausConnection) {
    const serverId = 'srv_scheduler';
    const chatId = 'cht_scheduler';
    const agentId = 'agt_scheduler';
    const anchorMessageId = 'msg_scheduler_anchor';
    await haus.db
        .insert(serversTable)
        .values({ displayName: 'Scheduler Server', id: serverId, slug: 'scheduler-server' });
    await haus.db.insert(chatsTable).values({
        id: chatId,
        isAll: true,
        kind: 'channel',
        lastMessageSequence: 1,
        name: 'all',
        serverId,
    });
    await haus.db.insert(agentsTable).values({
        displayName: 'Cove',
        handle: 'scheduler-cove',
        homeTimezone: 'America/New_York',
        id: agentId,
        homeProjectId: await testAgentHome(haus.db, serverId),
        serverId,
    });
    await haus.db.insert(chatMessagesTable).values({
        authorAgentId: agentId,
        chatId,
        content: 'Anchor',
        createdAt: new Date('2026-07-26T12:00:00.000Z'),
        id: anchorMessageId,
        nonce: 'anchor',
        sequence: 1,
        serverId,
    });
    await haus.db.insert(remindersTable).values({
        anchorChatId: chatId,
        anchorMessageId,
        createdAt: new Date('2026-07-26T12:00:00.000Z'),
        fireAt: dueAt,
        id: 'rem_scheduler',
        ownerAgentId: agentId,
        repeat: 'every:1h',
        serverId,
        status: 'scheduled',
        timezone: 'America/New_York',
        title: 'Recover me',
        updatedAt: new Date('2026-07-26T12:00:00.000Z'),
    });
}

export async function configureComputer(haus: HausConnection) {
    await haus.db.insert(usersTable).values({ authSubject: 'cf_scheduler', id: 'usr_scheduler' });
    await haus.db.insert(serverMembershipsTable).values({
        id: 'mem_scheduler',
        role: 'owner',
        serverId: 'srv_scheduler',
        userId: 'usr_scheduler',
    });
    await haus.db.insert(computersTable).values({
        attachedByUserId: 'usr_scheduler',
        credentialHash: 'a'.repeat(64),
        id: 'cmp_ssssssssssssssss',
        serverId: 'srv_scheduler',
    });
    await haus.db
        .update(agentsTable)
        .set({
            computerId: 'cmp_ssssssssssssssss',
            desiredModelId: 'fake-model',
            desiredRuntimeId: 'fake',
        })
        .where(eq(agentsTable.id, 'agt_scheduler'));
}

export function registerSuiteLifecycle() {
    afterEach(async () => {
        await suiteState.connection?.close();
        await suiteState.cluster?.stop();
        if (suiteState.attachmentRoot) {
            await rm(suiteState.attachmentRoot, { force: true, recursive: true });
        }
        suiteState.connection = null;
        suiteState.cluster = null;
        suiteState.attachmentRoot = null;
    });
}
