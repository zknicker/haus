import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { pullAgentEvents } from '../src/agent-api/inbox.ts';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { countQueuedInboxItems, readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentsTable, messageClaimsTable } from '../src/postgres/schema.ts';
import {
    FakeTransport,
    seedAgent,
    attachedDelivery,
    turnSummary,
    countTurns,
    countUnsettledPending,
    readExactVisibility,
    insertHumanMessage,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerReconnectReplaysBusyWorkCases() {
    test('reconnect replays busy work pulled by an unsettled active run', async () => {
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

        const followUpMessageId = await insertHumanMessage(seed, 'pull then crash', 2);
        await suiteState.connection.db.insert(messageClaimsTable).values({
            assigneeAgentId: seed.agentId,
            chatId: seed.chatId,
            claimedAt: new Date(),
            createdByUserId: seed.userId,
            messageId: followUpMessageId,
            number: 1,
            origin: 'composed',
            serverId: seed.serverId,
            status: 'in_progress',
        });
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'pull then crash',
            dedupeKey: followUpMessageId,
            serverId: seed.serverId,
        });
        await pullAgentEvents(suiteState.connection.db, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            runId,
            runnerId: createOpaqueId('arc'),
            serverId: seed.serverId,
        });

        await delivery.onRunnerReconnect();

        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]?.runId).toBe(runId);
        expect(starts[1]?.inbox.map((item) => item.content)).toEqual(['first', 'pull then crash']);
        expect(starts[1]?.inbox[1]?.claim).toMatchObject({
            assigneeAgentId: seed.agentId,
            number: 1,
            status: 'in_progress',
        });
        expect(await countUnsettledPending(seed.agentId)).toBe(2);
        expect(await readExactVisibility(seed.agentId)).toMatchObject([
            { messageId: firstMessageId, seenAt: null, servedRunId: runId },
            { messageId: followUpMessageId, seenAt: null, servedRunId: runId },
        ]);
    });

    test('Stop persists across a restart, suppresses wakes, and keeps accumulating', async () => {
        const seed = await seedAgent();
        const { delivery, runner, transport } = attachedDelivery(seed);
        const generationBefore = await suiteState.connection.db
            .select({ generation: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'live work',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });

        await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
        const stops = runner.framesOfType('stop');
        expect(stops).toHaveLength(1);
        expect(stops[0]?.runId).toBe(runId);
        const stopped = await readDeliveryState(suiteState.connection.db, seed.agentId);
        expect(stopped?.stopped).toBe(true);
        expect(stopped?.activeRunId).toBeNull();

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'while stopped',
            dedupeKey: `msg_2_${seed.serverId}`,
            serverId: seed.serverId,
        });
        expect(runner.starts()).toHaveLength(1);
        expect(await countQueuedInboxItems(suiteState.connection.db, seed.agentId)).toBe(2);

        const restarted = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);
        await restarted.start({ agentId: seed.agentId, serverId: seed.serverId });
        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]?.inbox.map((item) => item.content)).toEqual([
            'live work',
            'while stopped',
        ]);
        expect((await readDeliveryState(suiteState.connection.db, seed.agentId))?.stopped).toBe(
            false
        );
        const generationAfter = await suiteState.connection.db
            .select({ generation: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(generationAfter).toEqual(generationBefore);
    });

    test('queues while the Computer is offline and redelivers on reconnect', async () => {
        const seed = await seedAgent();
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'buffered',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        expect(transport.sent).toHaveLength(0);
        const pending = await readDeliveryState(suiteState.connection.db, seed.agentId);
        expect(pending?.activeRunId).toBeNull();

        transport.online.add(seed.computerId);

        runner.attach(seed.agentId);
        await delivery.onComputerReconnect(seed.computerId);
        const starts = runner.starts();
        expect(starts).toHaveLength(1);
        expect(starts[0]?.runId).toBe(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.activeRunId
        );
    });

    test('repeated reconnects settle one durable result for one delivery', async () => {
        const seed = await seedAgent();
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'buffered once',
            dedupeKey: `msg_reconnect-once_${seed.serverId}`,
            serverId: seed.serverId,
            source: 'delivery_problem',
        });

        transport.online.add(seed.computerId);

        runner.attach(seed.agentId);
        await delivery.onComputerReconnect(seed.computerId);
        await delivery.onRunnerReconnect();
        await delivery.onRunnerReconnect();

        const starts = runner.starts();
        expect(starts).toHaveLength(5);
        expect(new Set(starts.map((frame) => frame.runId)).size).toBe(1);
        const runId = starts[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );
        await delivery.onComputerReconnect(seed.computerId);

        expect(runner.starts()).toHaveLength(5);
        expect(await countTurns(seed.agentId)).toBe(1);
        expect(await countUnsettledPending(seed.agentId)).toBe(0);
    });

    test('records a duplicate turn summary exactly once', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'work',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });

        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );

        expect(await countTurns(seed.agentId)).toBe(1);
        expect(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.activeRunId
        ).toBeNull();
    });

    test('reconnect resends an acknowledged in-flight run (Computer lost its turn)', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'work',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });

        await delivery.sweep();
        expect(runner.starts()).toHaveLength(1);

        await delivery.onRunnerReconnect();
        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]?.runId).toBe(runId);
    });
}
