import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { advanceSeenCursor } from '../src/agent-delivery/cursors.ts';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    agentsTable,
    computersTable,
} from '../src/postgres/schema.ts';
import { configureAgent } from '../src/server-agents/configure-agent.ts';
import {
    seedAgent,
    attachedDelivery,
    turnSummary,
    readRotations,
    insertHumanMessage,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';

export function registerAppliesDeferredConfigurationOneCases() {
    test('applies deferred configuration with one strongest Reset generation', async () => {
        const seed = await seedAgent();
        const { delivery, runner, transport } = attachedDelivery(seed);

        await suiteState.connection.db
            .update(computersTable)
            .set({
                health: 'healthy',
                reportedInventory: {
                    runtimes: [
                        {
                            id: 'fake',
                            label: 'Fake',
                            models: [
                                { id: 'fake-model', label: 'Fake model' },
                                { id: 'new-model', label: 'New model' },
                            ],
                        },
                    ],
                },
            })
            .where(eq(computersTable.id, seed.computerId));

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'finish before resetting',
            dedupeKey: 'config-reset-active-run',
            serverId: seed.serverId,
            source: 'delivery_problem',
        });
        const first = runner.starts()[0];
        if (!first) {
            throw new Error('Expected the active run to start.');
        }
        await delivery.onAck({ agentId: seed.agentId, runId: first.runId });

        const configured = await configureAgent(
            suiteState.connection.db,
            {
                subject: 'config-reset-owner',
                id: seed.userId,
            },
            {
                agentId: seed.agentId,
                modelId: 'new-model',
                runtimeId: 'fake',
                serverId: seed.serverId,
            }
        );
        await delivery.applyAgentConfiguration(configured);

        await delivery.reset({ ...seed, kind: 'full', resetBy: `user:${seed.userId}` });

        expect(transport.sent.map(({ frame }) => frame.type)).toEqual([
            'drive-pull',
            'agent-configure',
            'agent-reset',
        ]);
        expect(runner.sent.map((frame) => frame.type)).toEqual([
            'runner-start',
            'stop',
            'agent-reset',
        ]);
        expect(runner.framesOfType('stop')).toEqual([
            { agentId: seed.agentId, runId: first.runId, type: 'stop' },
        ]);
        expect(runner.framesOfType('agent-reset')).toEqual([
            {
                agentId: seed.agentId,
                kind: 'full',
                sessionGeneration: 2,
                type: 'agent-reset',
            },
        ]);
        expect(transport.framesOfType('agent-configure')).toHaveLength(1);
        expect(transport.framesOfType('agent-configure')[0]).toMatchObject({
            modelId: 'new-model',
            runtimeId: 'fake',
            sessionGeneration: 2,
            sessionResetKind: 'full',
        });
        expect(runner.starts()).toHaveLength(1);
        expect(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.activeRunId
        ).toBeNull();

        const [afterReset] = await suiteState.connection.db
            .select({ sessionGeneration: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(afterReset?.sessionGeneration).toBe(2);
        expect(await readRotations(seed.agentId)).toEqual([{ generation: 2, reason: 'full' }]);
    });

    test('rotates deferred configuration when an empty notice run is retired', async () => {
        const seed = await seedAgent();
        const { delivery, runner, transport } = attachedDelivery(seed);
        const messageId = await insertHumanMessage(seed, 'notice to retire', 2);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'notice to retire',
            dedupeKey: messageId,
            serverId: seed.serverId,
        });
        const first = runner.starts()[0];
        if (!first) {
            throw new Error('Expected the notice run to start.');
        }
        expect(first.inboxDelivery).toBe('notice');
        await delivery.onAck({ agentId: seed.agentId, runId: first.runId });

        await suiteState.connection.db
            .update(agentsTable)
            .set({ desiredModelId: 'new-model' })
            .where(eq(agentsTable.id, seed.agentId));
        await advanceSeenCursor(suiteState.connection.db, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            sequence: 2,
            serverId: seed.serverId,
        });

        await delivery.onRunnerReconnect();

        expect(runner.starts()).toHaveLength(1);
        expect(transport.framesOfType('agent-configure')).toMatchObject([
            {
                modelId: 'new-model',
                sessionGeneration: 2,
            },
        ]);
        expect(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.activeRunId
        ).toBeNull();
        expect(await readRotations(seed.agentId)).toEqual([
            { generation: 2, reason: 'configuration' },
        ]);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'next after empty notice',
            dedupeKey: `msg_after_${seed.serverId}`,
            serverId: seed.serverId,
        });

        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]).toMatchObject({
            modelId: 'new-model',
            sessionGeneration: 2,
        });
        expect(transport.sent.map(({ frame }) => frame.type)).toEqual([
            'drive-pull',
            'agent-configure',
            'drive-pull',
        ]);
        const [agent] = await suiteState.connection.db
            .select({ sessionGeneration: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(agent?.sessionGeneration).toBe(2);
    });

    test('bounds one drain and carries the overflow in a later run', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        const padding = 'x'.repeat(10_000);
        for (let index = 1; index <= 3; index += 1) {
            await suiteState.connection.db.insert(agentInboxTable).values({
                agentId: seed.agentId,
                chatId: seed.chatId,
                content: `msg-${index}-${padding}`,
                dedupeKey: `msg_${index}`,
                id: createOpaqueId('inb'),
                serverId: seed.serverId,
                source: 'delivery_problem',
            });
        }
        await suiteState.connection.db
            .insert(agentDeliveryTable)
            .values({ agentId: seed.agentId, serverId: seed.serverId });

        await delivery.sweep();
        const first = runner.starts()[0];
        expect(first?.inbox.map((item) => item.content.slice(0, 6))).toEqual(['msg-1-', 'msg-2-']);

        await delivery.onAck({ agentId: seed.agentId, runId: first?.runId ?? '' });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, first?.runId ?? '', 'completed')
        );
        const second = runner.starts()[1];
        expect(second?.inbox.map((item) => item.content.slice(0, 6))).toEqual(['msg-3-']);
    });
}
