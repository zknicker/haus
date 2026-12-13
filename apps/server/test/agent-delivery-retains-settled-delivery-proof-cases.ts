import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { attestAgentEvents, pullAgentEvents } from '../src/agent-api/inbox.ts';
import { countQueuedInboxItems } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentTurnsTable } from '../src/postgres/schema.ts';
import {
    seedAgent,
    attachedDelivery,
    turnSummary,
    countUnsettledPending,
    readDeliveryLedger,
    insertHumanMessage,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';

export function registerRetainsSettledDeliveryProofCases() {
    test('retains a settled delivery as proof the Agent read an FYI and answered nothing', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const messageId = await insertHumanMessage(seed, 'fyi, the deploy finished', 1);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'fyi, the deploy finished',
            dedupeKey: messageId,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });
        await pullAgentEvents(suiteState.connection.db, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            runId,
            runnerId: createOpaqueId('arc'),
            serverId: seed.serverId,
        });
        const served = await readDeliveryLedger(seed.agentId);
        expect(served).toMatchObject([{ dedupeKey: messageId, state: 'served' }]);
        expect(served[0]?.acceptedAt).not.toBeNull();

        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed', false)
        );

        expect(await countQueuedInboxItems(suiteState.connection.db, seed.agentId)).toBe(0);
        expect(await countUnsettledPending(seed.agentId)).toBe(0);
        const ledger = await readDeliveryLedger(seed.agentId);
        expect(ledger).toMatchObject([
            { dedupeKey: messageId, settledRunId: runId, state: 'seen' },
        ]);
        expect(ledger[0]?.seenAt).not.toBeNull();

        const [turn] = await suiteState.connection.db
            .select({
                failureKind: agentTurnsTable.failureKind,
                messageCount: agentTurnsTable.messageCount,
                outputProduced: agentTurnsTable.outputProduced,
                status: agentTurnsTable.status,
            })
            .from(agentTurnsTable)
            .where(eq(agentTurnsTable.runId, runId));
        expect(turn).toEqual({
            failureKind: null,
            messageCount: 0,
            outputProduced: false,
            status: 'completed',
        });
        expect(runner.starts()).toHaveLength(1);
    });

    test('exact visibility does not consume an unseen message across a gap', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const firstMessageId = await insertHumanMessage(seed, 'earlier note', 1);
        const secondMessageId = await insertHumanMessage(seed, 'later note', 2);

        for (const [index, messageId] of [firstMessageId, secondMessageId].entries()) {
            await deliverHumanMessage(suiteState.connection.db, delivery, {
                agentId: seed.agentId,
                chatId: seed.chatId,
                content: index === 0 ? 'earlier note' : 'later note',
                dedupeKey: messageId,
                sequence: index + 1,
                serverId: seed.serverId,
            });
        }
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });

        await attestAgentEvents(
            suiteState.connection.db,
            {
                agentId: seed.agentId,
                chatId: seed.chatId,
                computerId: seed.computerId,
                runId,
                runnerId: createOpaqueId('arc'),
                serverId: seed.serverId,
            },
            [{ chatId: seed.chatId, id: secondMessageId, sequence: 2 }]
        );
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed', false)
        );

        expect(await countQueuedInboxItems(suiteState.connection.db, seed.agentId)).toBe(1);
        const ledger = await readDeliveryLedger(seed.agentId);
        expect(ledger).toHaveLength(2);
        expect(ledger.find((row) => row.dedupeKey === firstMessageId)).toMatchObject({
            settledRunId: null,
            state: 'queued',
        });
        expect(ledger.find((row) => row.dedupeKey === secondMessageId)).toMatchObject({
            settledRunId: runId,
            state: 'seen',
        });
    });

    test('wakes an idle Agent with the Trigger fire envelope already in its frame', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const fireId = createOpaqueId('trf');
        const envelope = `\u26a1 Trigger: nightly\nfire=${fireId}`;

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: envelope,
            createdAt: new Date(),
            dedupeKey: fireId,
            serverId: seed.serverId,
            source: 'trigger',
        });

        const start = runner.starts()[0];
        expect(start).toMatchObject({ inboxDelivery: 'concrete' });
        expect(start?.inbox.map((item) => item.id)).toEqual([fireId]);
        expect(start?.inbox[0]).toMatchObject({
            content: envelope,
            senderHandle: 'trigger',
            senderType: 'trigger',
        });
        expect(start?.totalPending).toBe(0);
        const runId = start?.runId ?? '';
        expect((await readDeliveryLedger(seed.agentId))[0]).toMatchObject({ state: 'accepted' });
        await delivery.onAck({ agentId: seed.agentId, runId });

        const accepted = await readDeliveryLedger(seed.agentId);
        expect(accepted[0]).toMatchObject({ dedupeKey: fireId, state: 'served' });
        expect(accepted[0]?.servedAt).not.toBeNull();

        const pulled = await pullAgentEvents(suiteState.connection.db, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            runId,
            runnerId: createOpaqueId('arc'),
            serverId: seed.serverId,
        });
        expect(pulled.messages).toHaveLength(0);
        expect(pulled.automations).toHaveLength(0);

        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );

        const ledger = await readDeliveryLedger(seed.agentId);
        expect(ledger).toHaveLength(1);
        expect(ledger[0]).toMatchObject({ dedupeKey: fireId, settledRunId: runId, state: 'seen' });
        expect(ledger[0]?.acceptedAt).not.toBeNull();
        expect(ledger[0]?.servedAt).not.toBeNull();
        expect(ledger[0]?.seenAt).not.toBeNull();
        expect(await countQueuedInboxItems(suiteState.connection.db, seed.agentId)).toBe(0);

        const messageId = await insertHumanMessage(seed, 'anything new?', 1);
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'anything new?',
            dedupeKey: messageId,
            sequence: 1,
            serverId: seed.serverId,
        });
        expect(runner.starts()[1]?.inbox.map((item) => item.id)).toEqual([messageId]);

        await delivery.onRunnerReconnect();
        const resent = runner.starts()[2];
        expect(resent?.runId).toBe(runner.starts()[1]?.runId);
        expect(resent?.inbox.map((item) => item.id)).toEqual([messageId]);
        expect(await readDeliveryLedger(seed.agentId)).toHaveLength(2);
    });
}
