import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { pullAgentEvents } from '../src/agent-api/inbox.ts';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { countQueuedInboxItems, readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentInboxTable, agentsTable } from '../src/postgres/schema.ts';
import {
    FakeTransport,
    seedAgent,
    attachedDelivery,
    turnSummary,
    countUnsettledPending,
    readExactVisibility,
    insertHumanMessage,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerIgnoresDuplicateDeliveryTheCases() {
    test('ignores a duplicate delivery of the same message', async () => {
        const seed = await seedAgent();
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'once',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'once',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        expect(await countUnsettledPending(seed.agentId)).toBe(1);

        transport.online.add(seed.computerId);

        runner.attach(seed.agentId);
        await delivery.onComputerReconnect(seed.computerId);
        expect(transport.framesOfType('agent-configure')).toEqual([
            {
                agentDescription: null,
                agentId: seed.agentId,
                agentName: 'Ada',
                brief: null,
                briefAuthorHandle: null,
                modelId: 'fake-model',
                reasoningEffort: 'medium',
                runtimeId: 'fake',
                sessionGeneration: 1,
                sessionResetKind: 'session',
                type: 'agent-configure',
            },
        ]);
        const starts = runner.starts();
        expect(starts).toHaveLength(1);
        expect(starts[0]?.inbox.map((item) => item.content)).toEqual(['once']);
    });

    test('replays durable Agent retirement tombstones on Computer reconnect', async () => {
        const seed = await seedAgent();
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);
        transport.online.add(seed.computerId);
        runner.attach(seed.agentId);

        await delivery.retireAgent({ agentId: seed.agentId, serverId: seed.serverId });
        expect(transport.framesOfType('agent-retire')).toEqual([
            { agentId: seed.agentId, type: 'agent-retire' },
        ]);
        transport.sent.length = 0;

        await suiteState.connection.db
            .update(agentsTable)
            .set({ retiredAt: new Date() })
            .where(eq(agentsTable.id, seed.agentId));

        await delivery.onComputerReconnect(seed.computerId);

        expect(transport.framesOfType('agent-retire')).toEqual([
            { agentId: seed.agentId, type: 'agent-retire' },
        ]);
        expect(transport.framesOfType('agent-configure')).toEqual([]);
        expect(runner.starts()).toEqual([]);
    });

    test.each([false, true])('busy notice acknowledgment=%s', async (acknowledged) => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const firstMessageId = await insertHumanMessage(seed, 'first', 1);
        const secondMessageId = await insertHumanMessage(seed, 'second', 2);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'first',
            dedupeKey: firstMessageId,
            sequence: 1,
            serverId: seed.serverId,
        });
        const firstRun = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId: firstRun });

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'second',
            dedupeKey: secondMessageId,
            sequence: 2,
            serverId: seed.serverId,
        });
        expect(runner.starts()).toHaveLength(1);
        const notices = runner.framesOfType('notice');
        expect(notices).toHaveLength(1);
        expect(notices[0]?.inbox.map((item) => item.content)).toEqual(['first', 'second']);
        expect(notices[0]?.totalPending).toBe(2);
        const firstInbox = runner.starts()[0]?.inbox.map((item) => item.content);
        expect(firstInbox).toEqual(['first']);
        if (acknowledged) {
            await delivery.onNoticeAck({
                agentId: seed.agentId,
                workIds: [firstMessageId, secondMessageId],
                runId: firstRun,
            });
        }

        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, firstRun, 'completed')
        );
        const starts = runner.starts();
        expect(starts).toHaveLength(acknowledged ? 1 : 2);
        if (!acknowledged) {
            expect(starts[1]?.inbox.some((item) => item.id === secondMessageId)).toBe(true);
        }
        expect(await countQueuedInboxItems(suiteState.connection.db, seed.agentId)).toBe(2);
    });

    test('settles explicitly pulled busy work with the active run without a second turn', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const firstMessageId = await insertHumanMessage(seed, 'first', 1);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'first',
            dedupeKey: firstMessageId,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });

        const followUpMessageId = await insertHumanMessage(seed, 'follow up', 2);
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'follow up',
            dedupeKey: followUpMessageId,
            serverId: seed.serverId,
        });
        const pulled = await pullAgentEvents(suiteState.connection.db, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            runId,
            runnerId: createOpaqueId('arc'),
            serverId: seed.serverId,
        });
        expect(pulled.messages.map((row) => row.message.content)).toEqual(['first', 'follow up']);
        expect(await readExactVisibility(seed.agentId)).toMatchObject([
            { messageId: firstMessageId, seenAt: null, servedRunId: runId },
            { messageId: followUpMessageId, seenAt: null, servedRunId: runId },
        ]);

        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );

        expect(runner.starts()).toHaveLength(1);
        expect(await countUnsettledPending(seed.agentId)).toBe(0);
        expect((await readExactVisibility(seed.agentId)).every((row) => row.seenAt)).toBe(true);
    });

    test('settles exact Computer-local visibility carried by the turn summary', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const messageId = await insertHumanMessage(seed, 'local cache body', 1);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'local cache body',
            dedupeKey: messageId,
            sequence: 1,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        await delivery.onTurnSettled(seed.computerId, {
            ...turnSummary(seed.agentId, runId, 'completed'),
            visibleMessages: [{ chatId: seed.chatId, id: messageId, sequence: 1 }],
        });

        expect(await countUnsettledPending(seed.agentId)).toBe(0);
        expect(await readExactVisibility(seed.agentId)).toMatchObject([
            { messageId, servedRunId: runId },
        ]);
        expect((await readExactVisibility(seed.agentId))[0]?.seenAt).not.toBeNull();
    });

    test('settlement tolerates valid visibility whose pending row was already removed', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const messageId = await insertHumanMessage(seed, 'removed after visibility', 1);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'removed after visibility',
            dedupeKey: messageId,
            sequence: 1,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        await suiteState.connection.db
            .delete(agentInboxTable)
            .where(eq(agentInboxTable.agentId, seed.agentId));

        await delivery.onTurnSettled(seed.computerId, {
            ...turnSummary(seed.agentId, runId, 'completed'),
            visibleMessages: [{ chatId: seed.chatId, id: messageId, sequence: 1 }],
        });

        expect(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.activeRunId
        ).toBeNull();
    });
}
