import { expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { subscribeToAgentLifecycle } from '../src/agent-delivery/lifecycle.ts';
import { countQueuedInboxItems, readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentsTable, chatMessagesTable } from '../src/postgres/schema.ts';
import {
    FakeTransport,
    seedAgent,
    attachedDelivery,
    turnSummary,
    suiteState,
} from './agent-delivery.fixture.ts';
import { testAgentHome } from './agent-home.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerOffersOrdinaryChatWorkCases() {
    test('offers ordinary Chat work as a notice and does not loop when it is deferred', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);
        const lifecycleController = new AbortController();
        const lifecycle = subscribeToAgentLifecycle(lifecycleController.signal)[
            Symbol.asyncIterator
        ]();
        const working = lifecycle.next();

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'hello there',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });

        const starts = runner.starts();
        expect(starts).toHaveLength(1);
        expect(starts[0]?.agentDisplayName).toBe('Ada');
        expect(starts[0]?.agentName).toBe(seed.agentHandle);
        expect(starts[0]?.homeTimezone).toBe('UTC');
        expect(starts[0]?.inbox.map((item) => item.content)).toEqual(['hello there']);
        expect(starts[0]?.inboxDelivery).toBe('notice');
        const runId = starts[0]?.runId ?? '';
        expect(await working).toMatchObject({
            done: false,
            value: { agentId: seed.agentId, chatId: seed.chatId, phase: 'working', runId },
        });

        const beforeAck = await readDeliveryState(suiteState.connection.db, seed.agentId);
        expect(beforeAck?.activeRunId).toBe(runId);
        expect(beforeAck?.acceptedAt).toBeNull();

        const reading = lifecycle.next();
        await delivery.onAck({ agentId: seed.agentId, runId });
        const afterAck = await readDeliveryState(suiteState.connection.db, seed.agentId);
        expect(afterAck?.acceptedAt).not.toBeNull();
        expect(await reading).toMatchObject({
            done: false,
            value: { agentId: seed.agentId, chatId: seed.chatId, phase: 'reading', runId },
        });

        const completed = lifecycle.next();
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, runId, 'completed')
        );
        const settled = await readDeliveryState(suiteState.connection.db, seed.agentId);
        expect(settled?.activeRunId).toBeNull();
        expect(await countQueuedInboxItems(suiteState.connection.db, seed.agentId)).toBe(1);
        expect(runner.starts()).toHaveLength(1);
        expect(await completed).toMatchObject({
            done: false,
            value: {
                agentId: seed.agentId,
                chatId: seed.chatId,
                outcome: 'completed',
                phase: 'settled',
                runId,
            },
        });
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'new identity',
            dedupeKey: `msg_2_${seed.serverId}`,
            serverId: seed.serverId,
        });
        expect(runner.starts()).toHaveLength(2);
        expect(runner.starts()[1]?.inbox.map((item) => item.content)).toEqual([
            'hello there',
            'new identity',
        ]);
        lifecycleController.abort();
    });

    test('preserves direct-attention metadata independently through wire replay', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: '@ada please inspect this.',
            dedupeKey: `msg_mentioned-replay_${seed.serverId}`,
            mentioned: true,
            serverId: seed.serverId,
            taskFollowReactivated: true,
        });
        await delivery.dispatchAgent(seed.agentId, seed.serverId, { resendActive: true });

        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts.map((frame) => frame.inbox[0]?.mentioned)).toEqual([true, true]);
        expect(starts.map((frame) => frame.inbox[0]?.taskFollowReactivated)).toEqual([true, true]);
    });

    test('keeps a queued message bound to its retired author after handle reuse', async () => {
        const seed = await seedAgent();
        const authorId = createOpaqueId('agt');
        const replacementId = createOpaqueId('agt');
        const handle = `echo-${randomBytes(4).toString('hex')}`;
        const messageId = createOpaqueId('msg');
        const echo = {
            computerId: seed.computerId,
            desiredModelId: 'fake-model',
            desiredRuntimeId: 'fake',
            displayName: 'Echo',
            handle,
            homeProjectId: await testAgentHome(suiteState.connection.db, seed.serverId),
            homeTimezone: 'UTC',
            serverId: seed.serverId,
        };
        await suiteState.connection.db
            .insert(agentsTable)
            .values({ ...echo, description: 'Original teammate', id: authorId });
        await suiteState.connection.db.insert(chatMessagesTable).values({
            authorAgentId: authorId,
            chatId: seed.chatId,
            content: 'Historical work',
            id: messageId,
            nonce: createOpaqueId('nonce'),
            sequence: 1,
            serverId: seed.serverId,
        });
        await suiteState.connection.db
            .update(agentsTable)
            .set({ retiredAt: new Date() })
            .where(eq(agentsTable.id, authorId));
        await suiteState.connection.db
            .insert(agentsTable)
            .values({ ...echo, description: 'Replacement teammate', id: replacementId });

        const transport = new FakeTransport();

        const runner = new RecordingRunner();
        transport.online.add(seed.computerId);
        runner.attach(seed.agentId);
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'Historical work',
            dedupeKey: messageId,
            sequence: 1,
            serverId: seed.serverId,
            source: `agent:${handle}`,
        });

        expect(runner.starts()[0]?.inbox[0]).toMatchObject({
            senderDescription: 'Original teammate',
            senderHandle: handle,
            senderType: 'agent',
        });
    });

    test('projects a trigger fire as its own sender type from @trigger', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: '⚡ Trigger: Sentry alerts',
            dedupeKey: createOpaqueId('trf'),
            sequence: 1,
            serverId: seed.serverId,
            source: 'trigger',
        });

        expect(runner.starts()[0]?.inbox[0]).toMatchObject({
            senderHandle: 'trigger',
            senderType: 'trigger',
        });
    });

    test('resends an unacknowledged delivery idempotently on the retry sweep', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'ping',
            dedupeKey: `msg_1_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const runId = runner.starts()[0]?.runId;

        await delivery.sweep();
        const starts = runner.starts();
        expect(starts).toHaveLength(2);
        expect(starts[1]?.runId).toBe(runId);
    });
}
