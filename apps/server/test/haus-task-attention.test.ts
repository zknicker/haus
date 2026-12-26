import { expect, test } from 'bun:test';
import { createTestProject } from './project.fixture.ts';
import { taskBoardFixture } from './task-board.fixture.ts';

const fixture = taskBoardFixture();
const { agentPost } = fixture;

test('a mention in a Task is one message: the Captain answers there and hears no more of it', async () => {
    const { handle, task } = await openTask('design', 'DSN', 'Attention check');
    const runner = await fixture.mintRunner('run_task_attention');
    const answer = (body: string) =>
        agentPost(runner, '/api/agent/tasks/send', { body, task: task.shortId });
    expect(await answer('Uninvited.')).toMatchObject({
        body: { code: 'TASK_SEND_NOT_CAPTAIN' },
        status: 403,
    });

    const mention = await say(task, `@${handle} which token is stale?`, 'attention-mention');
    expect(await pending(mention)).toEqual([{ mentioned: true }]);
    expect(await followed(task)).toEqual([]);
    expect(await pending(await say(task, 'Routine update.', 'attention-quiet'))).toEqual([]);

    expect(await answer('The staging one.')).toMatchObject({ status: 200 });
    expect(await followed(task)).toEqual([]);
    expect(await pending(await say(task, 'Thanks, rotating it.', 'attention-after'))).toEqual([]);

    const again = await say(task, `@${handle} and production?`, 'attention-again');
    expect(await pending(again)).toEqual([{ mentioned: true }]);
});

test('a Captain that follows a Task hears it until it unfollows, and a mention does not refollow it', async () => {
    const { handle, task } = await openTask('research', 'RSC', 'Follow check');
    await fixture.harness.sql`
        insert into agent_task_follows (server_id, agent_id, task_chat_id, task_chat_kind, followed)
        values (${fixture.serverId}, ${fixture.orbitAgentId}, ${task.chatId}, 'task', true)
    `;
    const runner = await fixture.mintRunner('run_task_unfollow');
    const ordinary = await say(task, 'Routine update.', 'follow-ordinary');
    expect(await pending(ordinary)).toEqual([{ mentioned: false }]);

    const target = `task:${task.shortId}`;
    expect(await agentPost(runner, '/api/agent/tasks/unfollow', { target })).toMatchObject({
        body: { target, unfollowed: true },
        status: 200,
    });
    expect(await pending(ordinary)).toEqual([]);
    const mention = await say(task, `@${handle} one direct follow-up.`, 'follow-mention');
    expect(await pending(mention)).toEqual([{ mentioned: true }]);
    expect(await followed(task)).toEqual([]);
    expect(await pending(await say(task, 'Ordinary again.', 'follow-after'))).toEqual([]);
});

async function openTask(name: string, key: string, title: string) {
    const project = await createTestProject(fixture.owner, {
        homeAgentIds: [fixture.orbitAgentId],
        key,
        name,
        serverId: fixture.serverId,
    });
    const { task } = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: project.id,
        prompt: title,
        requestId: `req-${name}`,
        serverId: fixture.serverId,
    });
    const [orbit] = (await fixture.harness.sql`
        select handle from agents where id = ${fixture.orbitAgentId}
    `) as { handle: string }[];
    return {
        handle: orbit?.handle ?? '',
        task: { chatId: task.chatId ?? '', shortId: task.shortId },
    };
}

type OpenedTask = Awaited<ReturnType<typeof openTask>>['task'];

async function say(task: OpenedTask, content: string, nonce: string) {
    const sent = await fixture.owner.trpc.chat.send.mutate({
        chatId: task.chatId,
        content,
        nonce,
        serverId: fixture.serverId,
    });
    return sent.message.id;
}

async function followed(task: OpenedTask) {
    return await fixture.harness.sql`
        select agent_id from agent_task_follows
        where agent_id = ${fixture.orbitAgentId} and task_chat_id = ${task.chatId} and followed
    `;
}

async function pending(messageId: string) {
    return await fixture.harness.sql`
        select mentioned from agent_inbox
        where agent_id = ${fixture.orbitAgentId} and dedupe_key = ${messageId}
    `;
}
