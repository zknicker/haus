import { expect, test } from 'bun:test';
import { pullAgentEvents } from '../src/agent-api/inbox.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    seedAgent,
    attachedDelivery,
    turnSummary,
    readDeliveryLedger,
    insertHumanMessage,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';

export function registerWakesIdleAgentConcretelyCases() {
    test('wakes an idle Agent concretely for a Reminder fire and a claim assignment', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const fireId = createOpaqueId('rmf');
        const assignmentKey = 'claim-assign:msg_assignment_concrete:1';

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: `\ud83d\udd14 Reminder: Stand-up\nfire=${fireId}`,
            createdAt: new Date(),
            dedupeKey: fireId,
            serverId: seed.serverId,
            source: 'reminder',
        });
        const reminderStart = runner.starts()[0];
        expect(reminderStart).toMatchObject({ inboxDelivery: 'concrete' });
        expect(reminderStart?.inbox.map((item) => item.id)).toEqual([fireId]);
        expect(reminderStart?.inbox[0]).toMatchObject({
            content: `\ud83d\udd14 Reminder: Stand-up\nfire=${fireId}`,
            senderHandle: 'reminder',
            senderType: 'system',
        });

        const reminderRun = reminderStart?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId: reminderRun });

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'Assigned to you: #4 Ship the upload flow',
            dedupeKey: assignmentKey,
            mentioned: true,
            serverId: seed.serverId,
            source: 'claim_assignment',
        });
        expect(runner.starts()).toHaveLength(1);
        expect(runner.framesOfType('notice')[0]?.inbox.map((item) => item.id)).toEqual([
            assignmentKey,
        ]);
        await delivery.onNoticeAck({
            agentId: seed.agentId,
            runId: reminderRun,
            workIds: [assignmentKey],
        });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, reminderRun, 'completed')
        );

        const assignmentStart = runner.starts()[1];
        expect(assignmentStart).toMatchObject({ inboxDelivery: 'concrete' });
        expect(assignmentStart?.inbox.map((item) => item.id)).toEqual([assignmentKey]);
        expect(assignmentStart?.inbox[0]).toMatchObject({
            content: 'Assigned to you: #4 Ship the upload flow',
            mentioned: true,
            senderHandle: 'haus',
            senderType: 'system',
        });
        await delivery.onAck({ agentId: seed.agentId, runId: assignmentStart?.runId ?? '' });
        expect((await readDeliveryLedger(seed.agentId)).map((row) => row.state).sort()).toEqual([
            'seen',
            'served',
        ]);
    });

    test('re-drives a Trigger fire that arrived while the Agent was busy', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const messageId = await insertHumanMessage(seed, 'look into the deploy', 1);
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'look into the deploy',
            dedupeKey: messageId,
            sequence: 1,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: seed.agentId, runId });

        const fireId = createOpaqueId('trf');
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: `\u26a1 Trigger: deploy\nfire=${fireId}`,
            createdAt: new Date(),
            dedupeKey: fireId,
            serverId: seed.serverId,
            source: 'trigger',
        });
        expect(runner.starts()).toHaveLength(1);
        const notice = runner.framesOfType('notice')[0];
        expect(notice?.inbox.map((item) => item.id)).toEqual([messageId, fireId]);
        await delivery.onNoticeAck({ agentId: seed.agentId, runId, workIds: [messageId, fireId] });
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );

        const next = runner.starts()[1];
        expect(next).toMatchObject({ inboxDelivery: 'concrete' });
        expect(next?.inbox.map((item) => item.id)).toEqual([fireId]);
        expect(next?.runId).not.toBe(runId);
        await delivery.onAck({ agentId: seed.agentId, runId: next?.runId ?? '' });
        const pulled = await pullAgentEvents(suiteState.connection.db, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            runId: next?.runId ?? '',
            runnerId: createOpaqueId('arc'),
            serverId: seed.serverId,
        });
        expect(pulled.automations).toHaveLength(0);
        expect(pulled.messages.map((row) => row.message.id)).toEqual([messageId]);
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, next?.runId ?? '', 'completed')
        );
        const ledger = await readDeliveryLedger(seed.agentId);
        expect(ledger.find((row) => row.dedupeKey === fireId)).toMatchObject({ state: 'seen' });
        expect(runner.starts()).toHaveLength(2);
    });
}
