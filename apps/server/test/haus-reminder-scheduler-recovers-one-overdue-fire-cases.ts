import { expect, test } from 'bun:test';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeTestRuntime } from '@haus/effect';
import { eq } from 'drizzle-orm';
import { createHausServerApplication } from '../src/haus-server-application.ts';
import { connectHausDatabase } from '../src/postgres/connection.ts';
import {
    agentInboxTable,
    chatMessagesTable,
    reminderAgentAttentionTable,
    reminderFiresTable,
    remindersTable,
} from '../src/postgres/schema.ts';
import { createReminderScheduler } from '../src/reminders/reminder-scheduler.ts';
import { tickReminders } from '../src/reminders/scheduler.ts';
import {
    appOrigin,
    dueAt,
    now,
    seedOverdueReminder,
    configureComputer,
    suiteState,
} from './haus-reminder-scheduler.fixture.ts';
import { startMigratedDatabase } from './postgres-cluster.ts';
import { recordingWires } from './reminder-scheduler-wires.ts';

export function registerRecoversOneOverdueFireCases() {
    test('recovers one overdue fire on startup and does not burst after restart', async () => {
        suiteState.cluster = await startMigratedDatabase();
        suiteState.connection = await connectHausDatabase(suiteState.cluster.databaseUrl);
        suiteState.attachmentRoot = await mkdtemp(join(tmpdir(), 'haus-reminder-attachments-'));
        await seedOverdueReminder(suiteState.connection);
        await suiteState.connection.close();
        suiteState.connection = null;

        const first = await createHausServerApplication({
            appOrigin,
            attachmentRoot: suiteState.attachmentRoot,
            databaseUrl: suiteState.cluster.databaseUrl,
            reminderClock: { now: () => now },
        });
        const firstHealth = await first.app.inject({ method: 'GET', url: '/healthz' });
        await first.close();

        const restarted = await createHausServerApplication({
            appOrigin,
            attachmentRoot: suiteState.attachmentRoot,
            databaseUrl: suiteState.cluster.databaseUrl,
            reminderClock: { now: () => now },
        });
        const restartHealth = await restarted.app.inject({ method: 'GET', url: '/healthz' });
        await restarted.close();

        suiteState.connection = await connectHausDatabase(suiteState.cluster.databaseUrl);
        const fires = await suiteState.connection.db.select().from(reminderFiresTable);
        expect(fires).toHaveLength(1);
        expect(fires[0]).toMatchObject({
            firedAt: now,
            scheduledFor: dueAt,
        });
        expect(firstHealth.json()).toEqual({
            reminders: {
                consecutiveFailures: 0,
                lastSuccessfulTickAt: now.toISOString(),
                status: 'healthy',
            },
            status: 'ok',
        });
        expect(restartHealth.json()).toEqual(firstHealth.json());
    });

    test('waits for an in-flight tick during graceful shutdown', async () => {
        const runtime = makeTestRuntime();
        const tickStarted = Promise.withResolvers<void>();
        const releaseTick = Promise.withResolvers<void>();
        const scheduler = await createReminderScheduler({
            clock: { now: () => now },
            runtime,
            tick: async () => {
                tickStarted.resolve();
                await releaseTick.promise;
            },
        });
        const starting = scheduler.start();
        await tickStarted.promise;

        let closed = false;
        const closing = scheduler.close().then(() => {
            closed = true;
        });
        await Promise.resolve();
        expect(closed).toBe(false);

        releaseTick.resolve();
        await Promise.all([starting, closing]);
        expect(closed).toBe(true);
        await runtime.dispose();
    });

    test('reports failures without exposing their details and recovers on success', async () => {
        const runtime = makeTestRuntime();
        let shouldFail = true;
        const scheduler = await createReminderScheduler({
            clock: { now: () => now },
            runtime,
            tick: async () => {
                if (shouldFail) {
                    throw new Error('database host and secret details');
                }
            },
        });

        await scheduler.start();
        expect(scheduler.health()).toEqual({
            consecutiveFailures: 1,
            lastSuccessfulTickAt: null,
            status: 'degraded',
        });
        expect(JSON.stringify(scheduler.health())).not.toContain('secret');

        shouldFail = false;
        await scheduler.wake();
        expect(scheduler.health()).toEqual({
            consecutiveFailures: 0,
            lastSuccessfulTickAt: now.toISOString(),
            status: 'healthy',
        });
        await scheduler.close();
        expect(scheduler.health()).toEqual({
            consecutiveFailures: 0,
            lastSuccessfulTickAt: now.toISOString(),
            status: 'stopped',
        });
        await runtime.dispose();
    });

    test('continues past one poisoned reminder and reports the degraded tick', async () => {
        suiteState.cluster = await startMigratedDatabase();
        suiteState.connection = await connectHausDatabase(suiteState.cluster.databaseUrl);
        await seedOverdueReminder(suiteState.connection);
        await suiteState.connection.db
            .update(remindersTable)
            .set({ repeat: 'daily@09:00', timezone: 'Not/A_Timezone' })
            .where(eq(remindersTable.id, 'rem_scheduler'));
        await suiteState.connection.db.insert(remindersTable).values({
            anchorChatId: 'cht_scheduler',
            anchorMessageId: 'msg_scheduler_anchor',
            createdAt: new Date('2026-07-26T12:00:00.000Z'),
            fireAt: new Date('2026-07-26T13:01:00.000Z'),
            id: 'rem_scheduler_healthy',
            ownerAgentId: 'agt_scheduler',
            serverId: 'srv_scheduler',
            status: 'scheduled',
            timezone: 'America/New_York',
            title: 'Still fires',
            updatedAt: new Date('2026-07-26T12:00:00.000Z'),
        });

        await expect(tickReminders(suiteState.connection.db, { now: () => now })).rejects.toThrow(
            'could not fire'
        );

        const fires = await suiteState.connection.db.select().from(reminderFiresTable);
        expect(fires).toHaveLength(1);
        expect(fires[0]?.reminderId).toBe('rem_scheduler_healthy');
    });

    test('dispatches script fires to Computer and wakes the Agent only for output', async () => {
        suiteState.cluster = await startMigratedDatabase();
        suiteState.connection = await connectHausDatabase(suiteState.cluster.databaseUrl);
        await seedOverdueReminder(suiteState.connection);
        await configureComputer(suiteState.connection);
        await suiteState.connection.db
            .update(remindersTable)
            .set({ repeat: null, script: 'printf changed' })
            .where(eq(remindersTable.id, 'rem_scheduler'));

        const { delivery, runner, transport } = recordingWires(suiteState.connection);
        runner.attach('agt_scheduler');
        await tickReminders(suiteState.connection.db, { now: () => now }, delivery);

        const command = transport.frames.find((frame) => frame.type === 'reminder-script');
        expect(command).toMatchObject({
            agentId: 'agt_scheduler',
            script: 'printf changed',
            type: 'reminder-script',
        });
        if (!command || command.type !== 'reminder-script') {
            throw new Error('Reminder script did not dispatch.');
        }
        expect(runner.starts()).toHaveLength(0);

        await delivery.onReminderScriptResult('cmp_ssssssssssssssss', {
            agentId: command.agentId,
            attentionId: command.attentionId,
            exitCode: 0,
            fireId: command.fireId,
            output: 'changed',
            timedOut: false,
            type: 'reminder-script-result',
        });
        expect(runner.starts()).toHaveLength(1);
        expect(
            await suiteState.connection.db.select().from(reminderAgentAttentionTable)
        ).toHaveLength(0);
        const [fire] = await suiteState.connection.db.select().from(reminderFiresTable);
        expect(fire).toMatchObject({
            scriptExitCode: 0,
            scriptOutput: 'changed',
            scriptTimedOut: false,
        });
        expect(
            (await suiteState.connection.db.select().from(chatMessagesTable)).map(
                (message) => message.id
            )
        ).toEqual(['msg_scheduler_anchor']);
        const [queued] = await suiteState.connection.db.select().from(agentInboxTable);
        expect(queued).toMatchObject({ dedupeKey: fire?.id, source: 'reminder' });
        expect(queued?.content).toBe(
            [
                '🔔 Reminder: Recover me',
                `fire=${fire?.id}`,
                '🔔 Reminder script output:',
                '  changed',
                `reply with: --cause ${fire?.id} on haus message send (a fire is not a message: it takes no claim, so do not create one)`,
            ].join('\n')
        );
    });
}
