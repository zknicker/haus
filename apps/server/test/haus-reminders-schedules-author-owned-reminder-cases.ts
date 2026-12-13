import { expect, test } from 'bun:test';
import {
    listReminders,
    scheduleReminder,
    tickReminders,
    updateReminder,
} from '../src/reminders/reminders.ts';
import { addAgent, suiteState } from './haus-reminders.fixture.ts';

export function registerSchedulesAuthorOwnedReminderCases() {
    test('schedules an author-owned reminder once and posts no receipt', async () => {
        const input = {
            anchorChatId: suiteState.chatId,
            anchorMessageId: suiteState.anchorMessageId,
            commandId: 'reminder-command-schedule-1',
            fireAt: new Date('2026-07-27T13:00:00.000Z'),
            repeat: 'daily@09:00',
            script: 'printf "check"',
            serverId: suiteState.serverId,
            timezone: 'America/New_York',
            title: 'Check deployment',
        };

        const created = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            input,
            {
                now: () => new Date('2026-07-26T12:00:00.000Z'),
            }
        );
        const retried = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            input,
            {
                now: () => new Date('2026-07-26T12:00:00.000Z'),
            }
        );

        expect(created.idempotent).toBe(false);
        expect(retried).toEqual({ ...created, idempotent: true });
        const listed = await listReminders(suiteState.connection.db, {
            actor: { agentId: suiteState.agentId, kind: 'agent' },
            serverId: suiteState.serverId,
        });
        expect(listed).toEqual([
            expect.objectContaining({
                anchorChatId: suiteState.chatId,
                anchorMessageId: suiteState.anchorMessageId,
                fireAt: input.fireAt.toISOString(),
                hasScript: true,
                id: created.reminder.id,
                ownerAgentId: suiteState.agentId,
                repeat: 'daily@09:00',
                scriptBytes: 14,
                status: 'scheduled',
                title: 'Check deployment',
            }),
        ]);

        const transcript = await suiteState.owner.trpc.chat.messages.query({
            chatId: suiteState.chatId,
            limit: 20,
            serverId: suiteState.serverId,
        });
        expect(transcript.messages.at(-1)?.id).toBe(suiteState.anchorMessageId);
        expect(transcript.messages.filter((message) => message.author.kind === 'system')).toEqual(
            []
        );
    });

    test('replays current schedule state after time and later mutations', async () => {
        const input = {
            anchorChatId: suiteState.chatId,
            anchorMessageId: suiteState.anchorMessageId,
            commandId: 'reminder-command-original-result',
            fireAt: new Date('2027-01-01T15:00:00.000Z'),
            serverId: suiteState.serverId,
            title: 'Original result',
        };
        const created = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            input,
            {
                now: () => new Date('2026-07-26T12:00:00.000Z'),
            }
        );
        const updated = await updateReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                commandId: 'reminder-command-original-result-update',
                expectedVersion: 1,
                reminderId: created.reminder.id,
                serverId: suiteState.serverId,
                title: 'Later state',
            },
            { now: () => new Date('2026-07-26T13:00:00.000Z') }
        );

        const replayed = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            input,
            {
                now: () => new Date('2027-02-01T12:00:00.000Z'),
            }
        );

        expect(replayed).toEqual({ ...updated, idempotent: true });
    });

    test('serializes concurrent retries of the same schedule command', async () => {
        const input = {
            anchorChatId: suiteState.chatId,
            anchorMessageId: suiteState.anchorMessageId,
            commandId: 'reminder-command-concurrent-schedule',
            fireAt: new Date('2026-07-27T15:00:00.000Z'),
            serverId: suiteState.serverId,
            title: 'Concurrent schedule retry',
        };

        const results = await Promise.all([
            scheduleReminder(suiteState.connection.db, suiteState.agentId, input, {
                now: () => new Date('2026-07-26T12:00:00.000Z'),
            }),
            scheduleReminder(suiteState.connection.db, suiteState.agentId, input, {
                now: () => new Date('2026-07-26T12:00:00.000Z'),
            }),
        ]);

        expect(results.map((result) => result.idempotent).sort()).toEqual([false, true]);
        expect(new Set(results.map((result) => result.reminder.id)).size).toBe(1);
    });

    test('rejects an Agent home timezone the reminder would store', async () => {
        const invalidAgentId = 'agt_invalid_timezone';
        await addAgent(invalidAgentId);
        await suiteState.harness.sql`
            update agents set home_timezone = 'Not/A_Timezone'
            where server_id = ${suiteState.serverId} and id = ${invalidAgentId}
        `;

        await expect(
            scheduleReminder(
                suiteState.connection.db,
                invalidAgentId,
                {
                    anchorChatId: suiteState.chatId,
                    anchorMessageId: suiteState.anchorMessageId,
                    commandId: 'invalid-timezone-schedule',
                    fireAt: new Date('2026-07-27T16:00:00.000Z'),
                    repeat: 'every:1d',
                    serverId: suiteState.serverId,
                    title: 'Invalid timezone',
                },
                { now: () => new Date('2026-07-26T12:00:00.000Z') }
            )
        ).rejects.toThrow('valid IANA timezone');
    });

    test('anchors a reminder directly on an inline reply and writes no receipt', async () => {
        const reply = await suiteState.owner.trpc.chat.send.mutate({
            chatId: suiteState.chatId,
            content: 'Inline reminder anchor',
            nonce: 'reminder-reply-anchor',
            replyToMessageId: suiteState.anchorMessageId,
            serverId: suiteState.serverId,
        });
        const scheduled = await scheduleReminder(
            suiteState.connection.db,
            suiteState.agentId,
            {
                anchorChatId: reply.message.chatId,
                anchorMessageId: reply.message.id,
                commandId: 'reminder-command-reply-schedule',
                fireAt: new Date('2026-07-26T13:00:00.000Z'),
                serverId: suiteState.serverId,
                title: 'Follow up on the reply',
            },
            { now: () => new Date('2026-07-26T12:00:00.000Z') }
        );

        await tickReminders(suiteState.connection.db, {
            now: () => new Date('2026-07-26T13:00:00.000Z'),
        });

        const transcript = await suiteState.owner.trpc.chat.messages.query({
            chatId: suiteState.chatId,
            limit: 50,
            serverId: suiteState.serverId,
        });
        expect(scheduled.reminder).toMatchObject({
            anchorChatId: suiteState.chatId,
            anchorMessageId: reply.message.id,
        });
        expect(transcript.messages.at(-1)?.id).toBe(reply.message.id);
    });
}
