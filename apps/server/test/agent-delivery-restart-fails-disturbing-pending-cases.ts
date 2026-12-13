import { expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { markCursorSubsumedSeen } from '../src/agent-delivery/cursors.ts';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { countQueuedInboxItems, readDeliveryState } from '../src/agent-delivery/store.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import {
    agentInboxCursorsTable,
    agentInboxTable,
    agentRunnerCredentialsTable,
    agentsTable,
    chatMessagesTable,
} from '../src/postgres/schema.ts';
import {
    FakeTransport,
    seedAgent,
    attachedDelivery,
    turnSummary,
    countUnsettledPending,
    readDeliveryLedger,
    readRotations,
    readChatMessageContents,
    suiteState,
} from './agent-delivery.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerRestartFailsDisturbingPendingCases() {
    test('Restart fails without disturbing pending work when the assigned Computer is offline', async () => {
        const seed = await seedAgent();
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);
        await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });

        await expect(
            delivery.restart({ agentId: seed.agentId, serverId: seed.serverId })
        ).rejects.toThrow('The runner must be online');
        expect(runner.sent).toEqual([]);
        expect((await readDeliveryState(suiteState.connection.db, seed.agentId))?.stopped).toBe(
            true
        );
        const [agent] = await suiteState.connection.db
            .select({ generation: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(agent?.generation).toBe(1);
    });

    test('Restart keeps a stopped Agent paused when the Computer disconnects before the command', async () => {
        const seed = await seedAgent();
        class DisconnectedRunner extends RecordingRunner {
            override send() {
                return false;
            }
        }
        const transport = new FakeTransport();
        const runner = new DisconnectedRunner();
        transport.online.add(seed.computerId);
        runner.attach(seed.agentId);
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);
        await delivery.stop({ agentId: seed.agentId, serverId: seed.serverId });
        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'restart me',
            dedupeKey: `msg_restart-disconnected_${seed.serverId}`,
            serverId: seed.serverId,
        });

        await expect(
            delivery.restart({ agentId: seed.agentId, serverId: seed.serverId })
        ).rejects.toThrow('disconnected before the Agent could restart');
        expect((await readDeliveryState(suiteState.connection.db, seed.agentId))?.stopped).toBe(
            true
        );
        expect(await readDeliveryLedger(seed.agentId)).toEqual([
            expect.objectContaining({
                dedupeKey: `msg_restart-disconnected_${seed.serverId}`,
                state: 'queued',
            }),
        ]);
    });

    test('Reset rotates the session and tells the assigned Computer to clear local state', async () => {
        const seed = await seedAgent();
        const { delivery, runner } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'reset me',
            dedupeKey: `msg_reset_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const first = runner.starts()[0];
        const runnerId = createOpaqueId('arc');
        await suiteState.connection.db.insert(agentRunnerCredentialsTable).values({
            agentId: seed.agentId,
            chatId: seed.chatId,
            computerId: seed.computerId,
            id: runnerId,
            runId: first?.runId ?? '',
            serverId: seed.serverId,
            tokenHash: randomBytes(32).toString('hex'),
        });

        await delivery.reset({ agentId: seed.agentId, kind: 'session', serverId: seed.serverId });

        expect(runner.framesOfType('stop')).toEqual([
            { agentId: seed.agentId, runId: first?.runId, type: 'stop' },
        ]);
        expect(runner.framesOfType('agent-reset')).toEqual([
            {
                agentId: seed.agentId,
                kind: 'session',
                sessionGeneration: 2,
                type: 'agent-reset',
            },
        ]);
        expect(
            (await readDeliveryState(suiteState.connection.db, seed.agentId))?.activeRunId
        ).toBeNull();
        expect(await countQueuedInboxItems(suiteState.connection.db, seed.agentId)).toBe(1);
        const [agent] = await suiteState.connection.db
            .select({ generation: agentsTable.sessionGeneration })
            .from(agentsTable)
            .where(eq(agentsTable.id, seed.agentId));
        expect(agent?.generation).toBe(2);
        const [credential] = await suiteState.connection.db
            .select({ revokedAt: agentRunnerCredentialsTable.revokedAt })
            .from(agentRunnerCredentialsTable)
            .where(eq(agentRunnerCredentialsTable.id, runnerId));
        expect(credential?.revokedAt).not.toBeNull();
        expect(await readRotations(seed.agentId)).toEqual([{ generation: 2, reason: 'session' }]);
        expect(await readChatMessageContents(seed.chatId)).toEqual([{ content: 'reset me' }]);
    });

    test('offline reset reconnects with authoritative configuration before redelivery', async () => {
        const seed = await seedAgent();
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(suiteState.connection.db, transport, undefined, runner);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'resume after reset',
            dedupeKey: `msg_offline-reset_${seed.serverId}`,
            serverId: seed.serverId,
        });
        await delivery.reset({ ...seed, kind: 'full', resetBy: `user:${seed.userId}` });
        expect(transport.sent).toEqual([]);

        transport.online.add(seed.computerId);

        runner.attach(seed.agentId);
        await delivery.onComputerReconnect(seed.computerId);

        expect(transport.sent.map(({ frame }) => frame.type)).toEqual([
            'agent-configure',
            'drive-pull',
        ]);
        expect(transport.framesOfType('agent-configure')[0]).toMatchObject({
            agentId: seed.agentId,
            sessionGeneration: 2,
            sessionResetKind: 'full',
        });
        expect(runner.starts()[0]).toMatchObject({
            agentId: seed.agentId,
            sessionGeneration: 2,
        });
    });

    test('resume rejection rotates on the Server and retries from a fresh session', async () => {
        const seed = await seedAgent();
        const { delivery, runner, transport } = attachedDelivery(seed);

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'continue this work',
            dedupeKey: `msg_resume-rejected_${seed.serverId}`,
            serverId: seed.serverId,
        });
        const firstRunId = runner.starts()[0]?.runId ?? '';
        await delivery.onTurnSettled(
            seed.computerId,
            turnSummary(seed.agentId, firstRunId, 'failed', false, 'session-resume')
        );

        expect(transport.sent.map(({ frame }) => frame.type)).toEqual([
            'drive-pull',
            'agent-configure',
            'drive-pull',
        ]);
        expect(transport.framesOfType('agent-configure')[0]).toMatchObject({
            agentId: seed.agentId,
            sessionGeneration: 2,
            sessionResetKind: 'session',
        });
        const retry = runner.starts()[1];
        expect(retry).toMatchObject({
            agentId: seed.agentId,
            inbox: [expect.objectContaining({ content: 'continue this work' })],
            sessionGeneration: 2,
        });
        expect(retry?.runId).not.toBe(firstRunId);
        expect(await readRotations(seed.agentId)).toEqual([{ generation: 2, reason: 'recovery' }]);
    });

    test('only a contiguous seen boundary subsumes queued work', async () => {
        const seed = await seedAgent();
        const messageId = createOpaqueId('msg');
        await suiteState.connection.db.insert(chatMessagesTable).values({
            authorUserId: seed.userId,
            chatId: seed.chatId,
            content: 'pull then crash',
            id: messageId,
            nonce: createOpaqueId('nonce'),
            sequence: 1,
            serverId: seed.serverId,
        });
        await suiteState.connection.db.insert(agentInboxTable).values({
            agentId: seed.agentId,
            chatId: seed.chatId,
            content: 'pull then crash',
            dedupeKey: messageId,
            id: createOpaqueId('inb'),
            serverId: seed.serverId,
            source: 'human',
        });
        await suiteState.connection.db.insert(agentInboxCursorsTable).values({
            agentId: seed.agentId,
            chatId: seed.chatId,
            seenUpToSequence: 0,
            serverId: seed.serverId,
            sessionGeneration: 1,
        });

        await markCursorSubsumedSeen(suiteState.connection.db, {
            agentId: seed.agentId,
            serverId: seed.serverId,
        });
        expect(await countUnsettledPending(seed.agentId)).toBe(1);

        await suiteState.connection.db
            .update(agentInboxCursorsTable)
            .set({ seenUpToSequence: 1 })
            .where(eq(agentInboxCursorsTable.agentId, seed.agentId));
        await markCursorSubsumedSeen(suiteState.connection.db, {
            agentId: seed.agentId,
            serverId: seed.serverId,
        });
        expect(await countUnsettledPending(seed.agentId)).toBe(0);
    });
}
