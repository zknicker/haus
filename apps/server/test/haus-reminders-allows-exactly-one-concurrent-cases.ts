import { expect, test } from 'bun:test';
import {
    cancelReminder,
    listReminderAgentAttention,
    listReminderFires,
    listReminders,
    ReminderVersionConflictError,
    scheduleReminder,
    snoozeReminder,
    tickReminders,
    updateReminder,
} from '../src/reminders/reminders.ts';
import { addAgent, suiteState } from './haus-reminders.fixture.ts';

export function registerAllowsExactlyOneConcurrentCases() {
    test('allows exactly one concurrent update or snooze at a version', async () => {
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'reminder-command-reschedule-race',
                fireAt: new Date('2026-07-30T14:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Reschedule race',
            },
            { now: () => new Date('2026-07-29T12:00:00.000Z') }
        );

        const results = await Promise.allSettled([
            updateReminder(
                suiteState.connection.db,
                suiteState.agentId,
                {
                    commandId: 'reminder-command-racing-update',
                    expectedVersion: 1,
                    reminderId: scheduled.reminder.id,
                    serverId: suiteState.serverId,
                    title: 'Update won',
                },
                { now: () => new Date('2026-07-29T13:00:00.000Z') }
            ),
            snoozeReminder(
                suiteState.connection.db,
                suiteState.agentId,
                {
                    commandId: 'reminder-command-racing-snooze',
                    duration: '30m',
                    expectedVersion: 1,
                    reminderId: scheduled.reminder.id,
                    serverId: suiteState.serverId,
                },
                { now: () => new Date('2026-07-29T13:00:00.000Z') }
            ),
        ]);

        expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
        const [rejected] = results.filter((result) => result.status === 'rejected');
        expect(rejected?.reason).toBeInstanceOf(ReminderVersionConflictError);
        const [persisted] = await listReminders(suiteState.connection.db, {
            actor: { agentId: suiteState.agentId, kind: 'agent' },
            serverId: suiteState.serverId,
        }).then((reminders) =>
            reminders.filter((reminder) => reminder.id === scheduled.reminder.id)
        );
        expect(persisted?.version).toBe(2);
    });

    test('cancels a retired author and purges its unacknowledged attention', async () => {
        const retiredAgentId = 'agt_retired_reminder';
        await addAgent(retiredAgentId);
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            retiredAgentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'retired-agent-schedule',
                fireAt: new Date('2026-07-30T13:00:00.000Z'),
                repeat: 'every:1h',
                serverId: suiteState.serverId,
                title: 'Retirement cleanup',
            },
            { now: () => new Date('2026-07-30T12:00:00.000Z') }
        );
        await tickReminders(suiteState.connection.db, {
            now: () => new Date('2026-07-30T13:00:00.000Z'),
        });
        await suiteState.harness.sql`
            update agents set retired_at = '2026-07-30T13:30:00.000Z'
            where server_id = ${suiteState.serverId} and id = ${retiredAgentId}
        `;

        await tickReminders(suiteState.connection.db, {
            now: () => new Date('2026-07-30T14:00:00.000Z'),
        });

        expect(
            await suiteState.harness.sql`
                select status, version from reminders
                where server_id = ${suiteState.serverId} and id = ${scheduled.reminder.id}
            `
        ).toEqual([{ status: 'canceled', version: 3 }]);
        expect(
            await suiteState.harness.sql`
                select id from reminder_agent_attention
                where server_id = ${suiteState.serverId} and reminder_id = ${scheduled.reminder.id}
            `
        ).toEqual([]);
        expect(
            await suiteState.harness.sql`
                select id from reminder_fires
                where server_id = ${suiteState.serverId} and reminder_id = ${scheduled.reminder.id}
            `
        ).toHaveLength(1);
    });

    test('keeps reminder state, mutations, and delivery isolated to its owning Agent', async () => {
        const otherAgentId = 'agt_other_reminder';
        await addAgent(otherAgentId);
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                commandId: 'owner-isolation-schedule',
                fireAt: new Date('2026-08-01T13:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Owner-only follow-up',
            },
            { now: () => new Date('2026-08-01T12:00:00.000Z') }
        );

        await expect(
            listReminders(suiteState.connection.db, {
                actor: { agentId: otherAgentId, kind: 'agent' },
                serverId: suiteState.serverId,
            })
        ).resolves.toEqual([]);
        await expect(
            listReminderFires(suiteState.connection.db, {
                actor: { agentId: otherAgentId, kind: 'agent' },
                reminderId: scheduled.reminder.id,
                serverId: suiteState.serverId,
            })
        ).rejects.toThrow(/not owned by this Agent/i);
        await expect(
            cancelReminder(
                suiteState.connection.db,
                otherAgentId,
                {
                    commandId: 'other-agent-cancel',
                    expectedVersion: scheduled.reminder.version,
                    reminderId: scheduled.reminder.id,
                    serverId: suiteState.serverId,
                },
                { now: () => new Date('2026-08-01T12:30:00.000Z') }
            )
        ).rejects.toThrow(/not owned by this Agent/i);
        await expect(
            updateReminder(
                suiteState.connection.db,
                otherAgentId,
                {
                    commandId: 'other-agent-update',
                    expectedVersion: scheduled.reminder.version,
                    reminderId: scheduled.reminder.id,
                    serverId: suiteState.serverId,
                    title: 'Hijacked follow-up',
                },
                { now: () => new Date('2026-08-01T12:30:00.000Z') }
            )
        ).rejects.toThrow(/not owned by this Agent/i);
        await expect(
            snoozeReminder(
                suiteState.connection.db,
                otherAgentId,
                {
                    commandId: 'other-agent-snooze',
                    duration: '1h',
                    expectedVersion: scheduled.reminder.version,
                    reminderId: scheduled.reminder.id,
                    serverId: suiteState.serverId,
                },
                { now: () => new Date('2026-08-01T12:30:00.000Z') }
            )
        ).rejects.toThrow(/not owned by this Agent/i);

        await tickReminders(suiteState.connection.db, {
            now: () => new Date('2026-08-01T13:00:00.000Z'),
        });
        await expect(
            listReminderAgentAttention(suiteState.connection.db, {
                agentId: suiteState.agentId,
                serverId: suiteState.serverId,
            })
        ).resolves.toContainEqual(
            expect.objectContaining({
                agentId: suiteState.agentId,
                reminderId: scheduled.reminder.id,
            })
        );
        await expect(
            listReminderAgentAttention(suiteState.connection.db, {
                agentId: otherAgentId,
                serverId: suiteState.serverId,
            })
        ).resolves.toEqual([]);
    });
}
