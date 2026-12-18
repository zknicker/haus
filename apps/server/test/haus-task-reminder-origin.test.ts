import { afterAll, beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import type { HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();
const askedContent = 'Benchmark the offer for Ada';
let runner: { token: string };
let bea: HausClient;
let dmMessageId: string;
let taskChatId: string;
let taskShortId: string;

async function agentPost(path: string, body: Record<string, unknown>) {
    const response = await fetch(new URL(path, fixture.harness.url), {
        body: JSON.stringify(body),
        headers: { authorization: `Bearer ${runner.token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    return {
        body: (await response.json()) as {
            code?: string;
            message?: string | { id: string };
            task?: { key: string };
        },
        status: response.status,
    };
}

beforeAll(async () => {
    const { owner, serverId } = fixture;
    runner = await fixture.mintRunner('run_task_reminder_dm_origin');
    bea = await fixture.signIn('user_task_reminder_bea', ['bea-reminders@haus.test']);
    const { token } = await owner.trpc.invitation.create.mutate({
        email: 'bea-reminders@haus.test',
        serverId,
    });
    await bea.trpc.invitation.accept.mutate({ token });
    await fixture.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${serverId}, ${fixture.channelId}, ${await fixture.readUserId('user_task_reminder_bea')})
    `;
    const dm = await owner.trpc.chat.send.mutate({
        agentId: fixture.orbitAgentId,
        content: askedContent,
        nonce: 'task_reminder_dm_origin',
        serverId,
        targetKind: 'captain',
    });
    dmMessageId = dm.message.id;
    const started = await agentPost('/api/agent/tasks/start', {
        brief: 'Benchmark the offer against last year.',
        from: dmMessageId,
        machine: fixture.computerId,
        target: 'captain:@orbit',
        title: 'Benchmark the offer',
    });
    taskShortId = started.body.task?.shortId ?? '';
    taskChatId =
        (await owner.trpc.task.get.query({ serverId, shortId: taskShortId })).chatId ??
        'missing task chat';
});

afterAll(async () => {
    bea?.close();
});

test('a reminder on a Task started from a Captain chat anchors on the Task’s own brief', async () => {
    const scheduled = await agentPost('/api/agent/reminders/schedule', {
        commandId: 'task-reminder-dm-origin-brief',
        fireAt: '2099-01-01T00:00:00.000Z',
        target: `task:${taskShortId}`,
        title: 'Check the offer',
    });

    expect(scheduled.status).toBe(200);
    const anchors = (await fixture.harness.sql`
        select anchor_chat_id, anchor_message_id from reminders
        where title = 'Check the offer'
    `) as { anchor_chat_id: string; anchor_message_id: string }[];
    expect(anchors.map((row) => row.anchor_chat_id)).toEqual([taskChatId]);
    expect(anchors.map((row) => row.anchor_message_id)).not.toContain(dmMessageId);
});

test('a reminder a Captain sets on its crew Task belongs to the Task agent, so it wakes the Task', async () => {
    const scheduled = await agentPost('/api/agent/reminders/schedule', {
        commandId: 'task-reminder-owner',
        fireAt: '2099-01-01T00:00:00.000Z',
        target: `task:${taskShortId}`,
        title: 'Recheck the benchmark',
    });

    expect(scheduled.status).toBe(200);
    const task = await fixture.owner.trpc.task.get.query({
        serverId: fixture.serverId,
        shortId: taskShortId,
    });
    expect(
        await fixture.harness.sql`
            select owner_agent_id from reminders where title = 'Recheck the benchmark'
        `
    ).toEqual([{ owner_agent_id: task.agentId }]);
});

test('a Task cannot set a reminder on another Task', async () => {
    const other = await agentPost('/api/agent/tasks/start', {
        brief: 'Check the other offer.',
        machine: fixture.computerId,
    });
    const otherTask = await fixture.owner.trpc.task.get.query({
        serverId: fixture.serverId,
        shortId: other.body.task?.shortId ?? '',
    });
    const asOther = await fixture.mintRunner(
        'run_task_reminder_other',
        otherTask.agentId ?? '',
        otherTask.chatId ?? '',
        false
    );
    const response = await fetch(new URL('/api/agent/reminders/schedule', fixture.harness.url), {
        body: JSON.stringify({
            commandId: 'task-reminder-other',
            fireAt: '2099-01-01T00:00:00.000Z',
            target: `task:${taskShortId}`,
            title: 'Poke the sibling',
        }),
        headers: { authorization: `Bearer ${asOther.token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    expect(response.status).toBe(404);
    expect(
        await fixture.harness.sql`select id from reminders where title = 'Poke the sibling'`
    ).toEqual([]);
});

test('a Task sets reminders only in its own chat', async () => {
    const task = await fixture.owner.trpc.task.get.query({
        serverId: fixture.serverId,
        shortId: taskShortId,
    });
    const asTask = await fixture.mintRunner(
        'run_task_reminder_outside',
        task.agentId ?? '',
        taskChatId,
        false
    );
    const schedule = async (messageId: string) => {
        const response = await fetch(
            new URL('/api/agent/reminders/schedule', fixture.harness.url),
            {
                body: JSON.stringify({
                    commandId: `task-reminder-outside-${messageId}`,
                    fireAt: '2099-01-01T00:00:00.000Z',
                    messageId,
                    title: 'Nudge the sender',
                }),
                headers: {
                    authorization: `Bearer ${asTask.token}`,
                    'content-type': 'application/json',
                },
                method: 'POST',
            }
        );
        expect(response.status).toBe(404);
        return await response.json();
    };
    expect(await schedule(dmMessageId)).toMatchObject({
        code: 'INVALID_TARGET',
        message: 'That message does not exist.',
    });
    const channel = await fixture.owner.trpc.chat.send.mutate({
        chatId: fixture.channelId,
        content: 'A visible channel message',
        nonce: 'task-reminder-channel',
        serverId: fixture.serverId,
    });
    expect(await schedule(channel.message.id)).toMatchObject({
        code: 'INVALID_TARGET',
        message: 'A Task sets reminders only in its own chat. Use --target task:<your short id>.',
    });
});
