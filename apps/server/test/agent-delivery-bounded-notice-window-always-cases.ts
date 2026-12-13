import { expect, test } from 'bun:test';
import { attestAgentEvents } from '../src/agent-api/inbox.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentInboxTable,
    chatMessagesTable,
    chatsTable,
    messageClaimsTable,
} from '../src/postgres/schema.ts';
import {
    seedAgent,
    attachedDelivery,
    insertHumanMessage,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';

export function registerBoundedNoticeWindowAlwaysCases() {
    test('a bounded notice window always contains the newly unnoticed identity', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'initial',
            dedupeKey: `msg_initial_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        for (let index = 0; index < 50; index += 1) {
            await deliverHumanMessage(suiteState.connection.db, delivery, {
                agentId: seed.agentId,
                chatId: seed.chatId,
                content: `backlog ${index}`,
                dedupeKey: `msg_backlog-${index}`,
                serverId: seed.serverId,
            });
        }
        const fullWindow = runner.framesOfType('notice').at(-1);
        await delivery.onNoticeAck({
            agentId: seed.agentId,
            workIds: fullWindow?.inbox.map((item) => item.id) ?? [],
            runId,
        });

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'newest',
            dedupeKey: `msg_newest_${seed.serverId}`,
            serverId: seed.serverId,
        });

        expect(
            runner
                .framesOfType('notice')
                .at(-1)
                ?.inbox.map((item) => item.id)
        ).toContain(`msg_newest_${seed.serverId}`);

        await delivery.onComputerReconnect(seed.computerId);
        const resentStart = runner.starts().at(-1);
        expect(resentStart?.inbox.map((item) => item.id)).toEqual([`msg_initial_${seed.serverId}`]);
        await delivery.onAck({ agentId: seed.agentId, runId });
        expect(
            runner
                .framesOfType('notice')
                .at(-1)
                ?.inbox.map((item) => item.id)
        ).toContain(`msg_newest_${seed.serverId}`);
    });

    test('accepts a repeated Computer-local visibility receipt after a committed receipt crash', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const messageId = await insertHumanMessage(seed, 'local cache retry', 1);
        const oldHistoryId = await insertHumanMessage(seed, 'old history', 2);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'local cache retry',
            dedupeKey: messageId,
            sequence: 1,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        const claimant = {
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            runId,
            runnerId: createOpaqueId('arc'),
            serverId: seed.serverId,
        };
        const identities = [{ chatId: seed.chatId, id: messageId, sequence: 1 }];

        await expect(
            attestAgentEvents(suiteState.connection.db, claimant, [
                ...identities,
                { chatId: seed.chatId, id: oldHistoryId, sequence: 2 },
            ])
        ).resolves.toEqual({ accepted: [messageId, oldHistoryId] });
        await expect(
            attestAgentEvents(suiteState.connection.db, claimant, identities)
        ).resolves.toEqual({
            accepted: [messageId],
        });
    });

    test('attests a multi-message Computer-local pull without wedging the transaction', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const messageIds = await Promise.all([
            insertHumanMessage(seed, 'claim anchor one', 1),
            insertHumanMessage(seed, 'claim anchor two', 2),
        ]);
        const channelId = createOpaqueId('cht');
        await suiteState.connection.db.insert(chatsTable).values({
            id: channelId,
            kind: 'channel',
            lastMessageSequence: 1,
            name: 'briefings',
            serverId: seed.serverId,
        });
        const originId = createOpaqueId('msg');
        await suiteState.connection.db.insert(chatMessagesTable).values({
            authorUserId: seed.userId,
            chatId: channelId,
            content: 'claim task origin',
            id: originId,
            nonce: createOpaqueId('nonce'),
            sequence: 1,
            serverId: seed.serverId,
        });
        const taskChatId = createOpaqueId('cht');
        await suiteState.connection.db.insert(chatsTable).values({
            id: taskChatId,
            kind: 'task',
            parentChatId: channelId,
            parentChatKind: 'channel',
            serverId: seed.serverId,
        });
        const briefingId = createOpaqueId('msg');
        await suiteState.connection.db.insert(chatMessagesTable).values({
            authorUserId: seed.userId,
            chatId: taskChatId,
            content: 'claim task briefing',
            id: briefingId,
            nonce: createOpaqueId('nonce'),
            sequence: 1,
            serverId: seed.serverId,
        });
        messageIds.push(briefingId);
        await suiteState.connection.db.insert(messageClaimsTable).values([
            {
                assigneeAgentId: seed.agentId,
                chatId: seed.chatId,
                createdByUserId: seed.userId,
                messageId: messageIds[0] ?? '',
                number: 1,
                origin: 'composed',
                serverId: seed.serverId,
                status: 'todo',
            },
            {
                assigneeAgentId: seed.agentId,
                chatId: seed.chatId,
                createdByUserId: seed.userId,
                messageId: messageIds[1] ?? '',
                number: 2,
                origin: 'composed',
                serverId: seed.serverId,
                status: 'todo',
            },
        ]);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'claim anchor one',
            dedupeKey: messageIds[0] ?? '',
            sequence: 1,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        await suiteState.connection.db.insert(agentInboxTable).values([
            {
                agentId: seed.agentId,
                chatId: seed.chatId,
                content: 'claim anchor two',
                dedupeKey: messageIds[1] ?? '',
                id: createOpaqueId('inb'),
                serverId: seed.serverId,
                source: 'human',
            },
            {
                agentId: seed.agentId,
                chatId: taskChatId,
                content: 'claim task briefing',
                dedupeKey: messageIds[2] ?? '',
                id: createOpaqueId('inb'),
                serverId: seed.serverId,
                source: 'human',
            },
        ]);
        const claimant = {
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            runId,
            runnerId: createOpaqueId('arc'),
            serverId: seed.serverId,
        };

        await expect(
            attestAgentEvents(
                suiteState.connection.db,
                claimant,
                messageIds.map((id, index) => ({
                    chatId: index === 2 ? taskChatId : seed.chatId,
                    id,
                    sequence: index === 2 ? 1 : index + 1,
                }))
            )
        ).resolves.toEqual({ accepted: messageIds });
    });
}
