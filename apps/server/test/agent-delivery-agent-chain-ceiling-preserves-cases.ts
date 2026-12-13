import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentDeliveryTable, agentInboxTable, agentsTable } from '../src/postgres/schema.ts';
import {
    seedAgent,
    attachedDelivery,
    turnSummary,
    countUnsettledPending,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';

export function registerAgentChainCeilingPreservesCases() {
    test('agent-only chain ceiling preserves work until human intent arrives', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        await suiteState.connection.db.insert(agentDeliveryTable).values({
            agentChainTurns: 16,
            agentId: seed.agentId,
            serverId: seed.serverId,
        });
        await suiteState.connection.db.insert(agentInboxTable).values({
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'agent ping',
            dedupeKey: `msg_agent-chain_${seed.serverId}`,
            id: createOpaqueId('inb'),
            serverId: seed.serverId,
            source: 'agent:wren',
        });

        await delivery.sweep();
        expect(runner.starts()).toHaveLength(0);
        expect(await countUnsettledPending(seed.agentId)).toBe(1);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'human reset',
            dedupeKey: `msg_human-reset_${seed.serverId}`,
            serverId: seed.serverId,
        });
        expect(runner.starts()).toHaveLength(1);
        expect(runner.starts()[0]?.inbox).toHaveLength(2);
    });

    test('an output sent from agent-authored notice metadata still spends chain budget', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'agent ping',
            dedupeKey: `msg_agent-notice-output_${seed.serverId}`,
            serverId: seed.serverId,
            source: 'agent:wren',
        });

        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed', true)
        );

        expect(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.agentChainTurns
        ).toBe(1);
        expect(await countUnsettledPending(seed.agentId)).toBe(1);
    });

    test('a resent run stays frozen and the next delivery uses the changed runtime and model', async () => {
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
        const first = runner.starts()[0];
        expect(first).toMatchObject({ modelId: 'fake-model', runtimeId: 'fake' });
        await delivery.onAck({ agentId: seed.agentId, runId: first?.runId ?? '' });

        await suiteState.connection.db
            .update(agentsTable)
            .set({ desiredModelId: 'new-model', desiredRuntimeId: 'new-runtime' })
            .where(eq(agentsTable.id, seed.agentId));

        await delivery.onRunnerReconnect();
        const resent = runner.starts()[1];
        expect(resent?.runId).toBe(first?.runId);
        expect(resent).toMatchObject({ modelId: 'fake-model', runtimeId: 'fake' });

        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, first?.runId ?? '', 'completed')
        );
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'next work',
            dedupeKey: `msg_2_${seed.serverId}`,
            serverId: seed.serverId,
            source: 'delivery_problem',
        });

        const next = runner.starts()[2];
        expect(next?.runId).not.toBe(first?.runId);
        expect(next).toMatchObject({ modelId: 'new-model', runtimeId: 'new-runtime' });
        expect(next?.inbox.map((item) => item.content)).toEqual(['next work']);
        expect(
            runner
                .starts()
                .filter(
                    (frame) => frame.modelId === 'new-model' && frame.runtimeId === 'new-runtime'
                )
        ).toHaveLength(1);
    });
}
