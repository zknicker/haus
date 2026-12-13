import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { agentsTable, computersTable } from '../src/postgres/schema.ts';
import { configureAgent } from '../src/server-agents/configure-agent.ts';
import { seedAgent, attachedDelivery, suiteState } from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';

export function registerAppliesDeferredConfigurationStopCases() {
    test('applies deferred configuration at Stop without auto-starting, then starts explicitly', async () => {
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
            content: 'finish before stopping',
            dedupeKey: 'config-stop-active-run',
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
                subject: 'config-stop-owner',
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

        await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });

        expect(runner.framesOfType('stop')).toEqual([
            { agentId: seed.agentId, runId: first.runId, type: 'stop' },
        ]);
        expect(runner.starts()).toHaveLength(1);
        expect(transport.framesOfType('agent-configure')).toHaveLength(1);
        expect(transport.framesOfType('agent-configure')[0]).toMatchObject({
            modelId: 'new-model',
            runtimeId: 'fake',
            sessionGeneration: 2,
        });
        expect((await readDeliveryState(suiteState.connection.db, seed.agentId))?.stopped).toBe(
            true
        );
        expect(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.activeRunId
        ).toBeNull();

        const [afterStop] = await suiteState.connection.db
            .select({ sessionGeneration: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(afterStop?.sessionGeneration).toBe(2);

        await delivery.start({ agentId: seed.agentId, serverId: seed.serverId });

        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]).toMatchObject({
            modelId: 'new-model',
            runtimeId: 'fake',
            sessionGeneration: 2,
        });
    });

    test('applies deferred configuration before Restart redrives pending work', async () => {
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
            content: 'finish before restarting',
            dedupeKey: 'config-restart-active-run',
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
                subject: 'config-restart-owner',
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

        await delivery.restart({ agentId: seed.agentId, serverId: seed.serverId });

        expect(runner.framesOfType('stop')).toEqual([
            { agentId: seed.agentId, runId: first.runId, type: 'stop' },
        ]);
        expect(transport.framesOfType('agent-configure')).toHaveLength(1);
        expect(transport.framesOfType('agent-configure')[0]).toMatchObject({
            modelId: 'new-model',
            runtimeId: 'fake',
            sessionGeneration: 2,
        });
        expect(runner.framesOfType('agent-restart')).toEqual([
            { agentId: seed.agentId, type: 'agent-restart' },
        ]);
        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]).toMatchObject({
            modelId: 'new-model',
            runtimeId: 'fake',
            sessionGeneration: 2,
        });
        expect(starts[1]?.runId).not.toBe(first.runId);

        const [afterRestart] = await suiteState.connection.db
            .select({ sessionGeneration: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(afterRestart?.sessionGeneration).toBe(2);
    });
}
