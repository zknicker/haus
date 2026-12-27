import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';
import { whileServerRowIsHeld } from './server-row-lock.ts';

const fixture = agentCreationFixture();
let orbit: { runId: string; token: string };

beforeAll(async () => {
    orbit = await fixture.mintRunner('run_reminder_membership', fixture.orbitAgentId);
});

test('a Captain that leaves while its reminder waits its turn does not set it', async () => {
    const { chatId, messageId } = await open('leaving-reminder');
    const { harness, serverId } = fixture;
    const started = Promise.withResolvers<Awaited<ReturnType<typeof schedule>>>();
    await whileServerRowIsHeld(harness.sql, serverId, async (queued) => {
        void schedule(messageId).then(started.resolve, started.reject);
        await queued(1);
        await leave(chatId);
    });

    expect(await started.promise).toMatchObject({
        body: { code: 'POST_OUTSIDE_CHANNEL' },
        status: 403,
    });
    expect(await remindersIn(chatId)).toEqual([]);
});

test('a reminder that fired is not set again by a Captain that left the channel', async () => {
    const { chatId, messageId } = await open('fired-reminder');
    const { reminder } = (await schedule(messageId)).body as unknown as {
        reminder: { id: string; version: number };
    };
    await fixture.harness.sql`update reminders set status = 'fired' where id = ${reminder.id}`;
    await leave(chatId);

    const snoozed = await fixture.post('/api/agent/reminders/snooze', orbit, {
        by: '1h',
        commandId: crypto.randomUUID(),
        expectedVersion: reminder.version,
        id: reminder.id,
    });

    expect(snoozed).toMatchObject({ body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 });
    expect(await remindersIn(chatId)).toEqual([{ status: 'fired' }]);
});

async function open(name: string) {
    const { orbitAgentId, owner, serverId } = fixture;
    const { id: chatId } = await createTestChannel(owner, {
        agentIds: [orbitAgentId],
        name,
        serverId,
    });
    const { message } = await owner.trpc.chat.send.mutate({
        chatId,
        content: 'Check the importer later.',
        nonce: crypto.randomUUID(),
        serverId,
    });
    return { chatId, messageId: message.id };
}

async function schedule(messageId: string) {
    return await fixture.post('/api/agent/reminders/schedule', orbit, {
        commandId: crypto.randomUUID(),
        fireAt: new Date(Date.now() + 3_600_000).toISOString(),
        messageId,
        title: 'Check the importer',
    });
}

async function leave(chatId: string) {
    await fixture.harness.sql`
        delete from channel_members
        where chat_id = ${chatId} and agent_id = ${fixture.orbitAgentId}
    `;
}

async function remindersIn(chatId: string) {
    return await fixture.harness.sql`
        select status from reminders where anchor_chat_id = ${chatId}
    `;
}
