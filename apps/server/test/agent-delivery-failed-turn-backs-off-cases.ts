import { expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentDeliveryTable,
    agentRunnerCredentialsTable,
    agentsTable,
} from '../src/postgres/schema.ts';
import {
    FakeTransport,
    seedAgent,
    attachedDelivery,
    turnSummary,
    countTurns,
    countUnsettledPending,
    addDmChat,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerFailedTurnBacksOffCases() {
    test('a failed turn backs off instead of tight-looping', async () => {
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

        await delivery.onTurnSettled(seed.computerId, turnSummary(seed.agentId, runId, 'failed'));
        expect(runner.starts()).toHaveLength(1);
        expect(await countUnsettledPending(seed.agentId)).toBe(1);
        const state = await readDeliveryState(suiteState.connection.db, seed.agentId);
        expect(state?.consecutiveFailures).toBe(1);
        expect(state?.retryAfter?.getTime()).toBeGreaterThan(Date.now());

        await delivery.sweep();
        expect(runner.starts()).toHaveLength(1);
    });

    test('an expired backoff redrives and settles the queued work once', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'retry me',
            dedupeKey: `msg_backoff-expiry_${seed.serverId}`,
            serverId: seed.serverId,
            source: 'delivery_problem',
        });
        const firstRunId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId: firstRunId });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, firstRunId, 'failed')
        );
        await suiteState.connection.db
            .update(agentDeliveryTable)
            .set({ retryAfter: new Date(Date.now() - 1) })
            .where(eq(agentDeliveryTable.agentId, seed.agentId));

        await delivery.sweep();
        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]?.runId).not.toBe(firstRunId);
        expect(starts[1]?.inbox.map((item) => item.content)).toEqual(['retry me']);

        const retryRunId = starts[1]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId: retryRunId });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, retryRunId, 'completed')
        );
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, retryRunId, 'completed')
        );
        await delivery.sweep();

        expect(runner.starts()).toHaveLength(2);
        expect(await countTurns(seed.agentId)).toBe(2);
        expect(await countUnsettledPending(seed.agentId)).toBe(0);
    });

    test('an operator-action failure pauses immediately instead of spending retries', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'work',
            dedupeKey: `msg_auth_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'failed', false, 'authentication')
        );

        const state = await readDeliveryState(suiteState.connection.db, seed.agentId);
        expect(state?.consecutiveFailures).toBe(1);
        expect(state?.lastFailureKind).toBe('authentication');
        expect(state?.pausedAt).not.toBeNull();
        expect(state?.retryAfter?.getTime()).toBeGreaterThan(Date.now() + 59 * 60_000);
        expect(await countUnsettledPending(seed.agentId)).toBe(1);
        await delivery.sweep();
        expect(runner.starts()).toHaveLength(1);
    });

    test('a floating-session run drains queued work across every target', async () => {
        const seed = await seedAgent();
        const chatB = await addDmChat(seed);
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'from chat A',
            dedupeKey: `msg_a1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: chatB,
            content: 'from chat B',
            dedupeKey: `msg_b1_${seed.serverId}`,
            serverId: seed.serverId,
        });

        expect(runner.starts()).toHaveLength(0);
        transport.online.add(seed.computerId);
        runner.attach(seed.agentId);
        await delivery.onComputerReconnect(seed.computerId);
        const first = runner.starts()[0];
        expect(first?.chatId).toBe(seed.chatId);
        expect(first?.inbox.map((item) => item.content)).toEqual(['from chat A', 'from chat B']);
        expect(first?.inbox.map((item) => item.chatId)).toEqual([seed.chatId, chatB]);
    });

    test('Stop revokes the run credential so it holds even without the socket', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'work',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
            source: 'delivery_problem',
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });

        const runnerId = createOpaqueId('arc');
        await suiteState.connection.db.insert(agentRunnerCredentialsTable).values({
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            id: runnerId,
            runId,
            serverId: seed.serverId,
            tokenHash: randomBytes(32).toString('hex'),
        });

        await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });

        const [credential] = await suiteState.connection.db
            .select({ revokedAt: agentRunnerCredentialsTable.revokedAt })
            .from(agentRunnerCredentialsTable)
            .where(eq(agentRunnerCredentialsTable.id, runnerId));
        expect(credential?.revokedAt).not.toBeNull();
    });

    test('Restart preserves the session generation and immediately redrives pending work', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'restart me',
            dedupeKey: `msg_restart_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const first = runner.starts()[0];

        await delivery.restart({ agentId: seed.agentId, serverId: seed.serverId });

        expect(runner.framesOfType('stop')).toEqual([
            { agentId: seed.agentId, runId: first?.runId, type: 'stop' },
        ]);
        expect(runner.framesOfType('agent-restart')).toEqual([
            { agentId: seed.agentId, type: 'agent-restart' },
        ]);
        expect(runner.starts()).toHaveLength(2);
        expect(runner.starts()[1]?.runId).not.toBe(first?.runId);
        const [agent] = await suiteState.connection.db
            .select({ generation: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(agent?.generation).toBe(1);
    });

    test('Restart resumes a stopped Agent and redrives its preserved inbox in the same session', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'restart me',
            dedupeKey: `msg_restart_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const first = runner.starts()[0];
        await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
        await delivery.restart({ agentId: seed.agentId, serverId: seed.serverId });

        expect((await readDeliveryState(suiteState.connection.db, seed.agentId))?.stopped).toBe(
            false
        );
        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]?.runId).not.toBe(first?.runId);
        expect(starts[1]?.sessionGeneration).toBe(first?.sessionGeneration);
        expect(starts[1]?.inbox).toEqual(first?.inbox);
        expect(runner.framesOfType('agent-restart')).toEqual([
            { agentId: seed.agentId, type: 'agent-restart' },
        ]);
    });
}
