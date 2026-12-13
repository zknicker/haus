import { expect, test } from 'bun:test';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { scheduleReminder, tickReminders } from '../src/reminders/reminders.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import {
    OfflineTransport,
    startCleanRun,
    fireNewTrigger,
    readCause,
    authorlessMessageCount,
    pullEvents,
    fireTrigger,
    agentRequest,
    mintRunnerToken,
    suiteState,
} from './haus-automation-provenance.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerAnswersTheFireContextCases() {
    test('answers the fire context for a Reminder-caused message and refuses the rest', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.channelId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'provenance-reminder-1',
                repeat: 'daily@09:00',
                serverId: suiteState.serverId,
                timezone: 'America/New_York',
                title: 'Check the deploy',
            },
            { now: () => new Date('2026-07-26T12:00:00.000Z') }
        );
        await tickReminders(
            suiteState.connection.db,
            { now: () => new Date('2026-07-26T14:00:00.000Z') },
            new AgentDelivery(suiteState.connection.db, new OfflineTransport())
        );
        const [fire] = (await suiteState.harness.sql`
        select id from reminder_fires where reminder_id = ${scheduled.reminder.id}
    `) as { id: string }[];

        const [advanced] = (await suiteState.harness.sql`
        select fire_at from reminders where id = ${scheduled.reminder.id}
    `) as { fire_at: Date }[];

        expect(await authorlessMessageCount()).toBe(0);
        const pulled = await pullEvents();
        expect(pulled.automations.find((row) => row.id === fire.id)).toEqual({
            content: [
                '🔔 Reminder: Check the deploy',
                `fire=${fire.id}`,
                `(next: ${advanced.fire_at.toISOString()})`,
                `reply with: --cause ${fire.id} on haus message send (a fire is not a message: it takes no claim, so do not create one)`,
            ].join('\n'),
            createdAt: expect.any(String),
            id: fire.id,
            senderHandle: 'reminder',
            senderType: 'system',
            target: '#all',
        });

        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            cause: fire.id,
            content: 'Deploy checked.',
            nonce: `provenance-reminder-${fire.id}`,
            target: '#all',
        });
        const messageId = sent.body.message?.id ?? '';

        const context = await suiteState.owner.trpc.automation.fireContext.query({
            messageId,
            serverId: suiteState.serverId,
        });
        expect(context).toMatchObject({
            anchorChatId: suiteState.channelId,
            anchorExcerpt: 'Wire the deploy webhook to me',
            anchorMessageId: suiteState.anchorMessageId,
            contentType: null,
            nextFireAt: advanced.fire_at.toISOString(),
            payload: null,
            payloadBytes: null,
            payloadTruncated: false,
            repeat: 'daily@09:00',
        });
        expect(context.cause).toMatchObject({
            automationId: scheduled.reminder.id,
            firedAt: '2026-07-26T14:00:00.000Z',
            fireId: fire.id,
            kind: 'reminder',
            live: { fireCount: 1, instruction: null, status: 'scheduled' },
            ownerAgentId: suiteState.agentId,
            summary: 'Every day at 09:00',
            title: 'Check the deploy',
        });

        const plain = await suiteState.owner.trpc.automation.fireContext
            .query({ messageId: suiteState.anchorMessageId, serverId: suiteState.serverId })
            .then(() => null)
            .catch((cause: { data?: { code?: string }; message?: string }) => cause);
        expect(plain?.data?.code).toBe('NOT_FOUND');
        expect(plain?.message).toMatch(/no automation provenance/i);
        await expect(
            suiteState.outsider.trpc.automation.fireContext.query({
                messageId,
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/member/i);
    });

    test('a fire answered in a Captain chat shows its context to every member', async () => {
        const dm = await openCaptainChat(suiteState.owner, {
            agentId: suiteState.agentId,
            serverId: suiteState.serverId,
        });
        const dmAnchor = await suiteState.owner.trpc.chat.send.mutate({
            chatId: dm.id,
            content: 'Watch the private queue',
            nonce: 'provenance-dm-anchor',
            serverId: suiteState.serverId,
        });
        const created = await agentRequest('POST', '/api/agent/triggers', {
            messageId: dmAnchor.message.id,
            title: 'Private alerts',
        });
        expect(created.status).toBe(200);
        const fireId = await fireTrigger(
            created.body.trigger?.id ?? '',
            created.body.secret ?? '',
            'q'
        );
        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            cause: fireId,
            content: 'Queue is clear.',
            nonce: `provenance-dm-${fireId}`,
            target: 'captain:@sage',
        });
        const messageId = sent.body.message?.id ?? '';

        await expect(
            suiteState.owner.trpc.automation.fireContext.query({
                messageId,
                serverId: suiteState.serverId,
            })
        ).resolves.toMatchObject({ anchorChatId: dm.id });
        await expect(
            suiteState.bystander.trpc.automation.fireContext.query({
                messageId,
                serverId: suiteState.serverId,
            })
        ).resolves.toMatchObject({ anchorChatId: dm.id });
    });

    test('infers the cause when the sole served inbox item was one fire', async () => {
        await startCleanRun('run_infer_sole');
        const fireId = await fireNewTrigger('Sole fire', 'sole-fire', 'ok');
        const inbox = await agentRequest('GET', '/api/agent/inbox');
        expect(inbox.body.rows?.find((row) => row.target === '#all')).toMatchObject({
            firstShortId: '-',
            latestShortId: '-',
        });
        const pulled = await pullEvents();
        expect(pulled.automations.map((row) => row.id)).toEqual([fireId]);

        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            content: 'Handled the sole fire.',
            nonce: 'infer-sole-fire',
            target: '#all',
        });
        const messageId = sent.body.message?.id ?? '';

        expect(await readCause(messageId)).toEqual({
            attribution: 'inferred',
            reminder_fire_id: null,
            trigger_fire_id: fireId,
        });
        const transcript = await suiteState.owner.trpc.chat.messages.query({
            chatId: suiteState.channelId,
            limit: 50,
            serverId: suiteState.serverId,
        });
        expect(
            transcript.messages.find((message) => message.id === messageId)?.cause
        ).toMatchObject({
            attribution: 'inferred',
            fireId,
        });
    });

    test('infers the cause of a fire the run was woken with, without any pull', async () => {
        await startCleanRun('run_infer_concrete');
        await suiteState.harness.sql`
        update agent_delivery
        set active_run_id = null, active_run_chat_id = null, active_run_computer_id = null,
            active_run_model_id = null, active_run_reasoning_effort = null,
            active_run_runtime_id = null, accepted_at = null, dispatched_at = null
        where agent_id = ${suiteState.agentId}
    `;
        const runner = new RecordingRunner();
        runner.attach(suiteState.agentId);
        const delivery = new AgentDelivery(
            suiteState.connection.db,
            new OfflineTransport(),
            undefined,
            runner
        );

        const fireId = await fireNewTrigger('Woken by the fire', 'concrete-fire', 'ok');
        await delivery.dispatchAgent(suiteState.agentId, suiteState.serverId);

        const [start] = runner.starts();
        if (!start) {
            throw new Error('Expected the fire to start a run.');
        }
        expect(start.inboxDelivery).toBe('concrete');
        expect(start.inbox.map((item) => item.id)).toEqual([fireId]);
        suiteState.runnerToken = await mintRunnerToken(suiteState.agentId, start.runId);
        await delivery.onAck({ agentId: suiteState.agentId, runId: start.runId });

        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            content: 'Answered the fire I woke up with.',
            nonce: 'infer-concrete-fire',
            target: '#all',
        });

        expect(await readCause(sent.body.message?.id ?? '')).toEqual({
            attribution: 'inferred',
            reminder_fire_id: null,
            trigger_fire_id: fireId,
        });
    });

    test('infers nothing when the run also saw a human message', async () => {
        await startCleanRun('run_infer_mixed');
        const fireId = await fireNewTrigger('Fire beside a human', 'mixed-fire', 'ok');
        await suiteState.owner.trpc.chat.send.mutate({
            chatId: suiteState.channelId,
            content: '@sage what about this?',
            nonce: 'infer-mixed-human',
            serverId: suiteState.serverId,
        });
        const pulled = await pullEvents();
        expect(pulled.automations.map((row) => row.id)).toEqual([fireId]);
        expect(pulled.messages).not.toHaveLength(0);

        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            content: 'Answering something in here.',
            nonce: 'infer-mixed',
            target: '#all',
        });

        expect(await readCause(sent.body.message?.id ?? '')).toBeNull();
    });

    test('infers nothing when two fires were served to the same run', async () => {
        await startCleanRun('run_infer_two');
        const first = await fireNewTrigger('First of two', 'two-fires-a', 'ok');
        const second = await fireNewTrigger('Second of two', 'two-fires-b', 'ok');
        const pulled = await pullEvents();
        expect(pulled.automations.map((row) => row.id).sort()).toEqual([first, second].sort());

        const sent = await agentRequest('POST', '/api/agent/messages/send', {
            content: 'One answer for two fires.',
            nonce: 'infer-two-fires',
            target: '#all',
        });

        expect(await readCause(sent.body.message?.id ?? '')).toBeNull();
    });
}
