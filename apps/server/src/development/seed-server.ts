import { computerProtocolVersion, GENERAL_TASK_KEY } from '@haus/api';
import { eq, inArray } from 'drizzle-orm';
import { createCaptainChat } from '../chats/captain-chat.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import {
    agentsTable,
    agentTokenUsageDailyTable,
    channelParticipantsTable,
    chatsTable,
    computersTable,
    mcpConnectionsTable,
    serverMembershipsTable,
    serversTable,
    usersTable,
} from '../postgres/schema.ts';
import { insertProject } from '../projects/insert-project.ts';
import { listAccessibleServers } from '../servers/accessible-servers.ts';
import { allChannelDescription, allChannelName } from '../servers/contracts.ts';
import { demoTokenUsage } from './demo-token-usage.ts';
import { developmentComputerCredentialHash } from './seed-computer-attachment.ts';
import { demoAgent } from './seed-demo-agent.ts';
import { insertSeedAvatars } from './seed-demo-avatars.ts';
import { seedServerDemoTasks } from './seed-demo-tasks.ts';
import { insertSeedServerMessages } from './seed-server-messages.ts';
import { ensureDevelopmentSeedSteps, type SeedDevelopmentServerOptions } from './seed-steps.ts';

const demoInventory = {
    name: 'Development Mac',
    runtimes: [
        {
            id: 'codex',
            label: 'Codex',
            models: [
                { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
                { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
            ],
        },
    ],
};

export async function seedDevelopmentServer(
    db: HausDatabase,
    userId: string,
    options: SeedDevelopmentServerOptions = {}
) {
    const existing = await listAccessibleServers(db, userId);
    if (existing[0]) {
        await ensureDevelopmentSeedSteps(db, existing[0], userId, options);
        return existing[0];
    }

    const seeded = await db.transaction(async (tx) => {
        const serverId = createOpaqueId('srv');
        const membershipId = createOpaqueId('mem');
        const channelId = createOpaqueId('cht');
        const demoChannelId = createOpaqueId('cht');
        const computerId = createOpaqueId('cmp');
        const blippyId = createOpaqueId('agt');
        const tinyId = createOpaqueId('agt');
        const mcpId = createOpaqueId('mcp');
        const now = new Date();
        const avatars = await insertSeedAvatars(tx);

        await tx
            .insert(serversTable)
            .values({ displayName: 'Dev Server', id: serverId, slug: 'dev' });
        await tx.insert(serverMembershipsTable).values({
            id: membershipId,
            role: 'owner',
            serverId,
            userId,
        });
        await tx
            .update(usersTable)
            .set({ avatarId: avatars.owner.id })
            .where(eq(usersTable.id, userId));
        await tx.insert(chatsTable).values({
            description: allChannelDescription,
            id: channelId,
            isAll: true,
            kind: 'channel',
            lastActivityAt: now,
            lastMessageSequence: 9,
            name: allChannelName,
            serverId,
        });
        await tx.insert(channelParticipantsTable).values({ chatId: channelId, serverId, userId });
        await insertProject(tx, {
            chat: {
                id: demoChannelId,
                lastActivityAt: now,
                lastMessageSequence: 2,
                name: 'product',
            },
            key: GENERAL_TASK_KEY,
            serverId,
            userIds: [userId],
        });
        await tx.insert(computersTable).values({
            architecture: process.arch,
            attachedByUserId: userId,
            credentialHash: developmentComputerCredentialHash(serverId, computerId),
            health: 'offline',
            id: computerId,
            operatingSystem: process.platform,
            productVersion: 'dev',
            protocolVersion: computerProtocolVersion,
            reportedInventory: demoInventory,
            serverId,
        });
        await tx.insert(agentsTable).values([
            demoAgent({
                avatar: avatars.blippy,
                computerId,
                createdByUserId: userId,
                description: 'Keeps the plan tight and surfaces decisions early.',
                displayName: 'Blippy',
                handle: 'blippy',
                homeProjectId: demoChannelId,
                id: blippyId,
                modelId: 'gpt-5.6-sol',
                reportedAt: now,
                serverId,
            }),
            demoAgent({
                avatar: avatars.tiny,
                computerId,
                createdByUserId: userId,
                description: 'Pressure-tests the details and keeps the work grounded.',
                displayName: 'Tiny',
                handle: 'tiny',
                homeProjectId: demoChannelId,
                id: tinyId,
                modelId: 'gpt-5.6-terra',
                reportedAt: now,
                serverId,
            }),
        ]);
        const captainChat = (agentId: string) =>
            createCaptainChat(tx, { agentId, ownerUserId: userId, serverId });
        const blippyDmId = await captainChat(blippyId);
        const tinyDmId = await captainChat(tinyId);
        await tx
            .update(chatsTable)
            .set({ lastActivityAt: now, lastMessageSequence: 1 })
            .where(inArray(chatsTable.id, [blippyDmId, tinyDmId]));
        const messages = await insertSeedServerMessages(tx, {
            blippyDmId,
            blippyId,
            channelId,
            demoChannelId,
            serverId,
            tinyDmId,
            tinyId,
            userId,
        });

        await seedServerDemoTasks(tx, {
            agents: { blippyId, tinyId },
            channels: { allId: channelId, demoId: demoChannelId },
            computerId,
            messages,
            serverId,
            userId,
        });

        await tx.insert(mcpConnectionsTable).values({
            auth: 'none',
            connected: true,
            headerNames: [],
            id: mcpId,
            name: 'Demo Tools',
            serverId,
            tools: ['search_docs', 'fetch_page'],
            url: 'https://example.invalid/mcp',
        });

        await tx.insert(agentTokenUsageDailyTable).values(
            demoTokenUsage(serverId, now, [
                { id: blippyId, modelId: 'gpt-5.6-sol', weight: 1 },
                { id: tinyId, modelId: 'gpt-5.6-terra', weight: 0.55 },
            ])
        );

        return { displayName: 'Dev Server', id: serverId, role: 'owner' as const, slug: 'dev' };
    });
    await ensureDevelopmentSeedSteps(db, seeded, userId, options);
    return seeded;
}
