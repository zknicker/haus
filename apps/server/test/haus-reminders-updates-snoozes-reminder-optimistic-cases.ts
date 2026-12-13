import { expect, test } from 'bun:test';
import {
    listReminderFires,
    listReminders,
    scheduleReminder,
    snoozeReminder,
    tickReminders,
    updateReminder,
} from '../src/reminders/reminders.ts';
import { suiteState } from './haus-reminders.fixture.ts';

export function registerUpdatesSnoozesReminderOptimisticCases() {
    test('updates and snoozes a reminder with optimistic versions', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-update-schedule',
                fireAt: new Date('2026-07-29T14:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Initial title',
            },
            { now: () => new Date('2026-07-29T12:00:00.000Z') }
        );
        const updateInput = {
            commandId: 'reminder-command-update',
            expectedVersion: 1,
            fireAt: new Date('2026-07-29T14:00:00.000Z'),
            reminderId: scheduled.reminder.id,
            repeat: 'weekly:mon,wed@10:00',
            script: 'echo opaque',
            serverId: suiteState.serverId,
            title: 'Updated title',
        };
        const updated = await updateReminder(
            suiteState.connection.db,
            suiteState.agentId,
            updateInput,
            {
                now: () => new Date('2026-07-29T12:30:00.000Z'),
            }
        );
        const snoozeInput = {
            commandId: 'reminder-command-snooze',
            duration: '30m',
            expectedVersion: 2,
            reminderId: scheduled.reminder.id,
            serverId: suiteState.serverId,
        };
        const snoozed = await snoozeReminder(
            suiteState.connection.db,
            suiteState.agentId,
            snoozeInput,
            {
                now: () => new Date('2026-07-29T13:00:00.000Z'),
            }
        );
        const retried = await snoozeReminder(
            suiteState.connection.db,
            suiteState.agentId,
            snoozeInput,
            {
                now: () => new Date('2026-07-29T14:00:00.000Z'),
            }
        );
        const replayedUpdate = await updateReminder(
            suiteState.connection.db,
            suiteState.agentId,
            updateInput,
            {
                now: () => new Date('2026-08-01T14:00:00.000Z'),
            }
        );

        expect(updated.reminder).toMatchObject({
            hasScript: true,
            repeat: 'weekly:mon,wed@10:00',
            title: 'Updated title',
            version: 2,
        });
        expect(snoozed.reminder).toMatchObject({
            fireAt: '2026-07-29T13:30:00.000Z',
            status: 'scheduled',
            version: 3,
        });
        expect(retried).toEqual({ ...snoozed, idempotent: true });
        expect(replayedUpdate).toEqual({ ...snoozed, idempotent: true });
    });

    test('serializes concurrent retries of the same update command', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-concurrent-update-schedule',
                fireAt: new Date('2026-07-30T15:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Concurrent update retry',
            },
            { now: () => new Date('2026-07-29T12:00:00.000Z') }
        );
        const input = {
            commandId: 'reminder-command-concurrent-update',
            expectedVersion: 1,
            reminderId: scheduled.reminder.id,
            serverId: suiteState.serverId,
            title: 'Updated exactly once',
        };

        const results = await Promise.all([
            updateReminder(suiteState.connection.db, suiteState.agentId, input, {
                now: () => new Date('2026-07-29T13:00:00.000Z'),
            }),
            updateReminder(suiteState.connection.db, suiteState.agentId, input, {
                now: () => new Date('2026-07-29T13:00:00.000Z'),
            }),
        ]);

        expect(results.map((result) => result.idempotent).sort()).toEqual([false, true]);
        expect(results[0]?.reminder).toEqual(results[1]?.reminder);
    });

    test('rejects an update whose recurrence cannot produce a supported future date', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-overflow-schedule',
                fireAt: new Date('2026-07-30T14:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Keep a valid cadence',
            },
            { now: () => new Date('2026-07-29T12:00:00.000Z') }
        );

        await expect(
            updateReminder(
                suiteState.connection.db,
                suiteState.agentId,
                {
                    commandId: 'reminder-command-overflow-update',
                    expectedVersion: 1,
                    reminderId: scheduled.reminder.id,
                    repeat: 'every:100000000d',
                    serverId: suiteState.serverId,
                },
                { now: () => new Date('2026-07-29T13:00:00.000Z') }
            )
        ).rejects.toThrow('supported date range');

        const [persisted] = await listReminders(suiteState.connection.db, {
            actor: { agentId: suiteState.agentId, kind: 'agent' },
            serverId: suiteState.serverId,
        }).then((reminders) =>
            reminders.filter((reminder) => reminder.id === scheduled.reminder.id)
        );
        expect(persisted).toMatchObject({ repeat: null, version: 1 });
    });

    test('does not resurrect a fired reminder without a new future fire time', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-fired-update-schedule',
                fireAt: new Date('2026-07-30T16:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Fire once',
            },
            { now: () => new Date('2026-07-30T15:00:00.000Z') }
        );
        await tickReminders(suiteState.connection.db, {
            now: () => new Date('2026-07-30T16:00:00.000Z'),
        });

        await expect(
            updateReminder(
                suiteState.connection.db,
                suiteState.agentId,
                {
                    commandId: 'reminder-command-fired-title-update',
                    expectedVersion: 2,
                    reminderId: scheduled.reminder.id,
                    serverId: suiteState.serverId,
                    title: 'Do not resurrect',
                },
                { now: () => new Date('2026-07-30T16:01:00.000Z') }
            )
        ).rejects.toThrow('future fire time');
        expect(
            await listReminderFires(suiteState.connection.db, {
                actor: { agentId: suiteState.agentId, kind: 'agent' },
                reminderId: scheduled.reminder.id,
                serverId: suiteState.serverId,
            })
        ).toHaveLength(1);
    });

    test('uses a server-owned fire nonce that a Chat member cannot squat', async () => {
        const fireAt = new Date('2026-07-31T15:00:00.000Z');
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-nonce-schedule',
                fireAt,
                serverId: suiteState.serverId,
                title: 'Unspoofed fire',
            },
            { now: () => new Date('2026-07-31T14:00:00.000Z') }
        );
        await suiteState.owner.trpc.chat.send.mutate({
            chatId: suiteState.chatId,
            content: 'Squatted client nonce',
            nonce: `reminder:fire:${scheduled.reminder.id}:${fireAt.toISOString()}`,
            serverId: suiteState.serverId,
        });

        await tickReminders(suiteState.connection.db, { now: () => fireAt });

        expect(
            await listReminderFires(suiteState.connection.db, {
                actor: { agentId: suiteState.agentId, kind: 'agent' },
                reminderId: scheduled.reminder.id,
                serverId: suiteState.serverId,
            })
        ).toHaveLength(1);
    });
}
