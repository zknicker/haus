import { expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentActivityTable,
    agentInboxTable,
    agentRunnerCredentialsTable,
    agentsTable,
    computersTable,
} from '../src/postgres/schema.ts';
import { configureAgent } from '../src/server-agents/configure-agent.ts';
import {
    FakeTransport,
    seedAgent,
    attachedDelivery,
    turnSummary,
    readRotations,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerDefersPublicAgentConfigurationCases() {
    test('defers a public Agent configuration change until the active run settles', async () => {
        const seed = await seedAgent();
        const { delivery, runner, transport } = attachedDelivery(seed);
        const runnerId = createOpaqueId('arc');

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
            content: 'finish this before switching models',
            dedupeKey: 'config-switch-active-run',
            serverId: seed.serverId,
            source: 'delivery_problem',
        });
        const first = runner.starts()[0];
        if (!first) {
            throw new Error('Expected the active run to start.');
        }
        await delivery.onAck({ agentId: seed.agentId, runId: first.runId });
        await suiteState.connection.db.insert(agentRunnerCredentialsTable).values({
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            id: runnerId,
            runId: first.runId,
            serverId: seed.serverId,
            tokenHash: randomBytes(32).toString('hex'),
        });

        const configured = await configureAgent(
            suiteState.connection.db,
            {
                subject: 'config-switch-owner',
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

        expect(configured.agent).toMatchObject({ desiredModelId: 'new-model' });
        expect(runner.framesOfType('stop')).toEqual([]);
        expect(transport.framesOfType('agent-configure')).toEqual([]);
        expect(runner.starts()).toHaveLength(1);
        expect(await readDeliveryState(suiteState.connection.db, seed.agentId)).toMatchObject({
            activeRunId: first.runId,
            activeRunModelId: 'fake-model',
            activeRunRuntimeId: 'fake',
        });
        const [pendingBeforeSettlement] = await suiteState.connection.db
            .select({ runId: agentInboxTable.runId, state: agentInboxTable.state })
            .from(agentInboxTable)
            .where(
                and(
                    eq(agentInboxTable.agentId, seed.agentId),
                    eq(agentInboxTable.dedupeKey, 'config-switch-active-run')
                )
            );
        expect(pendingBeforeSettlement).toEqual({ runId: first.runId, state: 'served' });
        const [credentialBeforeSettlement] = await suiteState.connection.db
            .select({ revokedAt: agentRunnerCredentialsTable.revokedAt })
            .from(agentRunnerCredentialsTable)
            .where(eq(agentRunnerCredentialsTable.id, runnerId));
        expect(credentialBeforeSettlement?.revokedAt).toBeNull();
        const [generationBeforeSettlement] = await suiteState.connection.db
            .select({ sessionGeneration: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(generationBeforeSettlement?.sessionGeneration).toBe(1);
        expect(await readRotations(seed.agentId)).toEqual([]);
        const failedActivity = await suiteState.connection.db
            .select({ phase: agentActivityTable.phase })
            .from(agentActivityTable)
            .where(
                and(
                    eq(agentActivityTable.agentId, seed.agentId),
                    eq(agentActivityTable.runId, first.runId),
                    eq(agentActivityTable.phase, 'failed')
                )
            );
        expect(failedActivity).toEqual([]);

        await delivery.onRunnerReconnect();
        const replayed = runner.starts()[1];
        expect(transport.framesOfType('agent-configure')).toEqual([]);
        expect(replayed).toMatchObject({
            modelId: 'fake-model',
            runtimeId: 'fake',
            sessionGeneration: 1,
            runId: first.runId,
        });

        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, first.runId, 'completed')
        );

        expect(transport.framesOfType('agent-configure')).toHaveLength(1);
        expect(transport.framesOfType('agent-configure')[0]).toMatchObject({
            modelId: 'new-model',
            runtimeId: 'fake',
            sessionGeneration: 2,
        });
        const [rotated] = await suiteState.connection.db
            .select({ sessionGeneration: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(rotated?.sessionGeneration).toBe(2);
        expect(await readRotations(seed.agentId)).toEqual([
            { generation: 2, reason: 'configuration' },
        ]);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'use the new model for this',
            dedupeKey: 'config-switch-next-run',
            serverId: seed.serverId,
            source: 'delivery_problem',
        });
        const starts = runner.starts();
        expect(starts).toHaveLength(3);
        expect(starts[2]).toMatchObject({
            modelId: 'new-model',
            runtimeId: 'fake',
            sessionGeneration: 2,
        });
    });

    test.each(['fake', 'grok-build'])(
        'defers %s effort changes until settlement',
        async (runtimeId) => {
            const seed = await seedAgent(runtimeId);
            const expectedGeneration = runtimeId === 'grok-build' ? 2 : 1;
            const transport = new FakeTransport();
            const runner = new RecordingRunner();
            transport.online.add(seed.computerId);
            runner.attach(seed.agentId);
            const delivery = new AgentDelivery(
                suiteState.connection.db,
                transport,
                undefined,
                runner
            );

            await suiteState.connection.db
                .update(computersTable)
                .set({
                    health: 'healthy',
                    reportedInventory: {
                        runtimes: [
                            {
                                id: runtimeId,
                                label: 'Fake',
                                models: [{ id: 'fake-model', label: 'Fake model' }],
                            },
                        ],
                    },
                })
                .where(eq(computersTable.id, seed.computerId));

            await deliverHumanMessage(suiteState.connection.db, delivery, {
                agentId: seed.agentId,
                chatId: seed.chatId,
                content: 'finish this before changing effort',
                dedupeKey: 'effort-switch-active-run',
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
                    subject: 'effort-switch-owner',
                    id: seed.userId,
                },
                {
                    agentId: seed.agentId,
                    modelId: 'fake-model',
                    reasoningEffort: 'high',
                    runtimeId,
                    serverId: seed.serverId,
                }
            );
            await delivery.applyAgentConfiguration(configured);

            expect(configured.agent).toMatchObject({ desiredReasoningEffort: 'high' });
            expect(runner.framesOfType('stop')).toEqual([]);
            expect(transport.framesOfType('agent-configure')).toEqual([]);
            expect(await readRotations(seed.agentId)).toEqual([]);

            await delivery.onTurnSettled(
                seed.computerId,
                turnSummary(seed.agentId, first.runId, 'completed')
            );

            expect(transport.framesOfType('agent-configure')).toHaveLength(1);
            expect(transport.framesOfType('agent-configure')[0]).toMatchObject({
                modelId: 'fake-model',
                reasoningEffort: 'high',
                runtimeId,
                sessionGeneration: expectedGeneration,
            });
            const [generationAfterSettlement] = await suiteState.connection.db
                .select({ sessionGeneration: agentsTable.sessionGeneration })
                .from(agentsTable)
                .where(eq(agentsTable.id, seed.agentId));
            expect(generationAfterSettlement?.sessionGeneration).toBe(expectedGeneration);
        }
    );
}
