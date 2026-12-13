import { expect, test } from 'bun:test';
import { eq } from 'drizzle-orm';
import { pullAgentEvents } from '../src/agent-api/inbox.ts';
import { connectHausDatabase } from '../src/postgres/connection.ts';
import {
    reminderAgentAttentionTable,
    reminderFiresTable,
    remindersTable,
} from '../src/postgres/schema.ts';
import { tickReminders } from '../src/reminders/scheduler.ts';
import {
    now,
    seedOverdueReminder,
    configureComputer,
    suiteState,
} from './haus-reminder-scheduler.fixture.ts';
import { startMigratedDatabase } from './postgres-cluster.ts';
import { recordingWires } from './reminder-scheduler-wires.ts';

export function registerReplaysOneOfflineScriptCases() {
    test('replays one offline script fire on reconnect and settles it exactly once', async () => {
        suiteState.cluster = await startMigratedDatabase();
        suiteState.connection = await connectHausDatabase(suiteState.cluster.databaseUrl);
        await seedOverdueReminder(suiteState.connection);
        await configureComputer(suiteState.connection);
        await suiteState.connection.db
            .update(remindersTable)
            .set({ repeat: 'daily@09:00', script: 'printf changed' })
            .where(eq(remindersTable.id, 'rem_scheduler'));

        const { delivery, runner, transport } = recordingWires(suiteState.connection);
        transport.online = false;
        await tickReminders(suiteState.connection.db, { now: () => now }, delivery);

        expect(transport.frames).toHaveLength(0);
        expect(
            await suiteState.connection.db.select().from(reminderAgentAttentionTable)
        ).toHaveLength(1);

        transport.online = true;
        runner.attach('agt_scheduler');
        await delivery.onComputerReconnect('cmp_ssssssssssssssss');
        const command = transport.frames.find((frame) => frame.type === 'reminder-script');
        expect(command).toMatchObject({
            agentId: 'agt_scheduler',
            script: 'printf changed',
            type: 'reminder-script',
        });
        if (!command || command.type !== 'reminder-script') {
            throw new Error('Reminder script did not replay on reconnect.');
        }

        const result = {
            agentId: command.agentId,
            attentionId: command.attentionId,
            exitCode: 0,
            fireId: command.fireId,
            output: 'changed',
            timedOut: false,
            type: 'reminder-script-result' as const,
        };
        await delivery.onReminderScriptResult('cmp_ssssssssssssssss', result);
        await delivery.onReminderScriptResult('cmp_ssssssssssssssss', result);
        await delivery.onComputerReconnect('cmp_ssssssssssssssss');

        expect(transport.frames.filter((frame) => frame.type === 'reminder-script')).toHaveLength(
            1
        );
        const starts = runner.starts();
        expect(starts.length).toBeGreaterThanOrEqual(1);
        expect(new Set(starts.map((frame) => frame.runId))).toHaveLength(1);
        expect(
            await suiteState.connection.db.select().from(reminderAgentAttentionTable)
        ).toHaveLength(0);
        const [fire] = await suiteState.connection.db.select().from(reminderFiresTable);
        expect(fire).toMatchObject({
            scriptExitCode: 0,
            scriptOutput: 'changed',
            scriptTimedOut: false,
        });
    });

    test('delivers one ordinary overdue reminder after reconnect and clears attention on completion', async () => {
        suiteState.cluster = await startMigratedDatabase();
        suiteState.connection = await connectHausDatabase(suiteState.cluster.databaseUrl);
        await seedOverdueReminder(suiteState.connection);
        await configureComputer(suiteState.connection);
        await suiteState.connection.db
            .update(remindersTable)
            .set({ repeat: null })
            .where(eq(remindersTable.id, 'rem_scheduler'));

        const { delivery, runner, transport } = recordingWires(suiteState.connection);
        transport.online = false;
        await tickReminders(suiteState.connection.db, { now: () => now }, delivery);

        expect(transport.frames).toHaveLength(0);
        expect(
            await suiteState.connection.db.select().from(reminderAgentAttentionTable)
        ).toHaveLength(1);

        transport.online = true;
        runner.attach('agt_scheduler');
        await delivery.onComputerReconnect('cmp_ssssssssssssssss');
        const starts = runner.starts();
        expect(starts).toHaveLength(1);
        const start = starts[0];
        if (!start) {
            throw new Error('Ordinary reminder did not start the Agent.');
        }
        expect(start.inboxDelivery).toBe('concrete');
        const [item] = start.inbox ?? [];
        const fireId = item?.id ?? '';
        const envelope = item?.content ?? '';
        expect(fireId).toMatch(/^rmf_/u);
        expect(item).toMatchObject({
            senderHandle: 'reminder',
            senderType: 'system',
            target: '#all',
        });
        expect(envelope).toBe(
            [
                '🔔 Reminder: Recover me',
                `fire=${fireId}`,
                `reply with: --cause ${fireId} on haus message send (a fire is not a message: it takes no claim, so do not create one)`,
            ].join('\n')
        );

        await delivery.onAck({ agentId: start.agentId, runId: start.runId });
        const pulled = await pullAgentEvents(suiteState.connection.db, {
            agentId: start.agentId,
            capabilities: [],
            chatId: 'cht_scheduler',
            computerId: 'cmp_ssssssssssssssss',
            runId: start.runId,
            runnerId: 'arc_scheduler',
            serverId: 'srv_scheduler',
        });
        expect(pulled.messages).toEqual([]);
        expect(pulled.automations).toEqual([]);
        await delivery.onTurnSettled('cmp_ssssssssssssssss', {
            agentId: start.agentId,
            endedAt: '2026-07-26T14:00:02.000Z',
            messageCount: 1,
            modelId: 'gpt-test',
            outputProduced: true,
            runId: start.runId,
            runtimeId: 'codex',
            startedAt: '2026-07-26T14:00:01.000Z',
            status: 'completed',
            summary: 'followed up',
            tokenUsage: null,
            activity: { operations: [] },
            type: 'turn',
        });

        expect(
            await suiteState.connection.db.select().from(reminderAgentAttentionTable)
        ).toHaveLength(0);
        await delivery.onComputerReconnect('cmp_ssssssssssssssss');
        expect(runner.starts()).toHaveLength(1);
    });
}
