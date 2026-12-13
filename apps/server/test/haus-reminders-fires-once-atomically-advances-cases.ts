import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
    cancelReminder,
    listReminderAgentAttention,
    listReminderFires,
    listReminders,
    ReminderVersionConflictError,
    scheduleReminder,
    tickReminders,
} from '../src/reminders/reminders.ts';
import { suiteState } from './haus-reminders.fixture.ts';

export function registerFiresOnceAtomicallyAdvancesCases() {
    test('fires once atomically, advances recurrence from now, and never executes scripts', async () => {
        const canaryPath = join(tmpdir(), `haus-server-script-canary-${crypto.randomUUID()}`);
        const script = `touch ${canaryPath}`;
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-fire-1',
                repeat: 'daily@09:00',
                script,
                serverId: suiteState.serverId,
                timezone: 'America/New_York',
                title: 'Run local watchdog',
            },
            { now: () => new Date('2026-07-26T12:00:00.000Z') }
        );
        const fireClock = { now: () => new Date('2026-07-26T14:00:00.000Z') };
        const lastBefore = (
            await suiteState.owner.trpc.chat.messages.query({
                chatId: suiteState.chatId,
                limit: 20,
                serverId: suiteState.serverId,
            })
        ).messages.at(-1)?.id;

        await Promise.all([
            tickReminders(suiteState.connection.db, fireClock),
            tickReminders(suiteState.connection.db, fireClock),
        ]);

        expect(existsSync(canaryPath)).toBe(false);
        expect(
            await listReminderFires(suiteState.connection.db, {
                actor: { agentId: suiteState.agentId, kind: 'agent' },
                reminderId: scheduled.reminder.id,
                serverId: suiteState.serverId,
            })
        ).toEqual([
            expect.objectContaining({
                firedAt: fireClock.now().toISOString(),
                reminderId: scheduled.reminder.id,
                scheduledFor: '2026-07-26T13:00:00.000Z',
            }),
        ]);
        expect(
            await listReminderAgentAttention(suiteState.connection.db, {
                agentId: suiteState.agentId,
                serverId: suiteState.serverId,
            })
        ).toContainEqual({
            agentId: suiteState.agentId,
            anchorChatId: suiteState.chatId,
            fireId: expect.any(String),
            id: expect.any(String),
            kind: 'reminder_script',
            queuedAt: fireClock.now().toISOString(),
            reminderId: scheduled.reminder.id,
            script,
        });
        expect(
            await listReminderAgentAttention(suiteState.connection.db, {
                agentId: suiteState.agentId,
                serverId: suiteState.serverId,
            })
        ).not.toContainEqual(
            expect.objectContaining({
                serverId: suiteState.serverId,
            })
        );
        const [updated] = await listReminders(suiteState.connection.db, {
            actor: { agentId: suiteState.agentId, kind: 'agent' },
            serverId: suiteState.serverId,
        }).then((reminders) =>
            reminders.filter((reminder) => reminder.id === scheduled.reminder.id)
        );
        expect(updated).toMatchObject({
            fireAt: '2026-07-27T13:00:00.000Z',
            status: 'scheduled',
            version: 2,
        });
        const transcript = await suiteState.owner.trpc.chat.messages.query({
            chatId: suiteState.chatId,
            limit: 20,
            serverId: suiteState.serverId,
        });
        expect(transcript.messages.at(-1)?.id).toBe(lastBefore);
    });

    test('makes cancellation idempotent and terminal before concurrent ticks', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-cancel-schedule',
                repeat: 'daily@09:00',
                serverId: suiteState.serverId,
                timezone: 'America/New_York',
                title: 'Cancel race',
            },
            { now: () => new Date('2026-07-28T12:00:00.000Z') }
        );
        const cancelInput = {
            commandId: 'reminder-command-cancel',
            expectedVersion: 1,
            reminderId: scheduled.reminder.id,
            serverId: suiteState.serverId,
        };

        const canceled = await cancelReminder(
            suiteState.connection.db,
            suiteState.agentId,
            cancelInput,
            {
                now: () => new Date('2026-07-28T13:00:00.000Z'),
            }
        );
        const retried = await cancelReminder(
            suiteState.connection.db,
            suiteState.agentId,
            cancelInput,
            {
                now: () => new Date('2026-07-28T13:01:00.000Z'),
            }
        );
        await Promise.all([
            tickReminders(suiteState.connection.db, {
                now: () => new Date('2026-08-28T13:00:00.000Z'),
            }),
            tickReminders(suiteState.connection.db, {
                now: () => new Date('2026-08-28T13:00:00.000Z'),
            }),
        ]);

        expect(canceled.reminder.status).toBe('canceled');
        expect(retried).toEqual({ ...canceled, idempotent: true });
        expect(
            await listReminderFires(suiteState.connection.db, {
                actor: { agentId: suiteState.agentId, kind: 'agent' },
                reminderId: scheduled.reminder.id,
                serverId: suiteState.serverId,
            })
        ).toHaveLength(0);
    });

    test('linearizes cancellation against a due fire', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-racing-cancel-schedule',
                fireAt: new Date('2026-07-28T13:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Cancel or fire once',
            },
            { now: () => new Date('2026-07-28T12:00:00.000Z') }
        );

        const [cancelResult] = await Promise.allSettled([
            cancelReminder(
                suiteState.connection.db,
                suiteState.agentId,
                {
                    commandId: 'reminder-command-racing-cancel',
                    expectedVersion: 1,
                    reminderId: scheduled.reminder.id,
                    serverId: suiteState.serverId,
                },
                { now: () => new Date('2026-07-28T13:00:00.000Z') }
            ),
            tickReminders(suiteState.connection.db, {
                now: () => new Date('2026-07-28T13:00:00.000Z'),
            }),
        ]);
        const [persisted] = await listReminders(suiteState.connection.db, {
            actor: { agentId: suiteState.agentId, kind: 'agent' },
            serverId: suiteState.serverId,
        }).then((reminders) =>
            reminders.filter((reminder) => reminder.id === scheduled.reminder.id)
        );
        const fires = await listReminderFires(suiteState.connection.db, {
            actor: { agentId: suiteState.agentId, kind: 'agent' },
            reminderId: scheduled.reminder.id,
            serverId: suiteState.serverId,
        });

        if (cancelResult.status === 'fulfilled') {
            expect(cancelResult.value.reminder.status).toBe('canceled');
            expect(persisted?.status).toBe('canceled');
            expect(fires).toHaveLength(0);
        } else {
            expect(cancelResult.reason).toBeInstanceOf(ReminderVersionConflictError);
            expect(persisted?.status).toBe('fired');
            expect(fires).toHaveLength(1);
        }
    });
}
