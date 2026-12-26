import { expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentHearingFixture } from './agent-hearing.fixture.ts';

const hearing = agentHearingFixture();
const { agents, channel, fixture, project, send, startTask } = hearing;

test('the App receives the lane refusal code on a send and on a person’s Task start', async () => {
    await expect(
        fixture.owner.trpc.chat.send.mutate({
            chatId: channel('web'),
            content: 'Can @bex check the API?',
            nonce: createOpaqueId('n'),
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({
        data: { chatLane: { code: 'MENTION_OUTSIDE_CHANNEL' }, code: 'FORBIDDEN' },
    });
    await expect(
        fixture.owner.trpc.task.start.mutate({
            computerId: fixture.computerId,
            model: 'gpt-5.6-sol',
            projectId: project('web'),
            prompt: 'Ask @bex about the API',
            requestId: createOpaqueId('req'),
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({
        data: { chatLane: { code: 'MENTION_OUTSIDE_PROJECT' }, code: 'FORBIDDEN' },
    });
});

test('a person’s claim cannot name or go to a Captain outside the channel', async () => {
    await expect(
        fixture.owner.trpc.claim.create.mutate({
            chatId: channel('web'),
            content: 'Hand the API check to @bex',
            nonce: createOpaqueId('n'),
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({ data: { chatLane: { code: 'MENTION_OUTSIDE_CHANNEL' } } });

    const { claim } = await fixture.owner.trpc.claim.create.mutate({
        chatId: channel('web'),
        content: 'Check the API',
        nonce: createOpaqueId('n'),
        serverId: fixture.serverId,
    });
    const assignees = await fixture.owner.trpc.claim.assignees.query({
        messageId: claim.messageId,
        serverId: fixture.serverId,
    });
    expect(assignees.map((agent) => agent.handle).toSorted()).toEqual(['ari', 'cyl']);
    await expect(
        fixture.owner.trpc.claim.assign.mutate({
            assignee: { agentId: agents.bex ?? '' },
            expectedVersion: claim.version,
            messageId: claim.messageId,
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({
        data: { code: 'BAD_REQUEST' },
        message: 'The assigned Agent must belong to the parent Chat.',
    });
    const assigned = await fixture.owner.trpc.claim.assign.mutate({
        assignee: { agentId: agents.ari ?? '' },
        expectedVersion: claim.version,
        messageId: claim.messageId,
        serverId: fixture.serverId,
    });
    expect(assigned.claim.assigneeAgentId).toBe(agents.ari);
});

test("an Agent cannot archive, remind on, or attach to another Project's Tasks, or react in a channel it is not in", async () => {
    const task = await startTask('web', 'Shrink the bundle');
    const posted = await send(channel('web'), 'The bundle is 4 MB.');
    const bex = await fixture.mintRunner(createOpaqueId('run'), agents.bex, channel('api'));
    const refused = { body: { code: 'POST_OUTSIDE_PROJECT' }, status: 403 };

    expect(
        await fixture.post('/api/agent/tasks/archive', bex, { task: task.shortId })
    ).toMatchObject(refused);
    expect(
        await fixture.post('/api/agent/reminders/schedule', bex, {
            commandId: createOpaqueId('cmd'),
            fireAt: new Date(Date.now() + 3_600_000).toISOString(),
            target: `task:${task.shortId}`,
            title: 'Check the bundle',
        })
    ).toMatchObject(refused);
    expect(
        await fixture.post('/api/agent/messages/react', bex, { emoji: '👍', messageId: posted })
    ).toMatchObject({ body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 });
    expect(
        await fixture.post('/api/agent/tasks/attach-pr', bex, {
            task: task.shortId,
            url: 'https://github.com/haus/web/pull/12',
        })
    ).toMatchObject(refused);
    expect(await fixture.harness.sql`select archived_at from tasks where id = ${task.id}`).toEqual([
        { archived_at: null },
    ]);

    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, channel('web'));
    expect(
        (await fixture.post('/api/agent/messages/react', ari, { emoji: '👍', messageId: posted }))
            .status
    ).toBe(200);
});

test('a moved Captain still works its own crew Tasks left in its old Project, and only those', async () => {
    const ariCrew = await startCrew('ari', 'Profile the bundle');
    const cylCrew = await startCrew('cyl', 'Trim the fonts');
    await fixture.owner.trpc.agent.setHome.mutate({
        agentId: agents.cyl ?? '',
        projectId: project('api'),
        serverId: fixture.serverId,
    });
    const cyl = await fixture.mintRunner(createOpaqueId('run'), agents.cyl, channel('api'));

    expect(
        await fixture.post('/api/agent/tasks/send', cyl, { body: 'Keep going.', task: cylCrew })
    ).toMatchObject({ status: 200 });
    expect(await fixture.post('/api/agent/tasks/archive', cyl, { task: cylCrew })).toMatchObject({
        status: 200,
    });
    expect(
        await fixture.post('/api/agent/tasks/send', cyl, { body: 'Status?', task: ariCrew })
    ).toMatchObject({ body: { code: 'TASK_SEND_NOT_CAPTAIN' }, status: 403 });
    expect(await fixture.post('/api/agent/tasks/archive', cyl, { task: ariCrew })).toMatchObject({
        body: { code: 'POST_OUTSIDE_PROJECT' },
        status: 403,
    });
});

async function startCrew(handle: string, title: string) {
    const runner = await fixture.mintRunner(createOpaqueId('run'), agents[handle], channel('web'));
    const body = { brief: `${title}.`, machine: fixture.computerId, target: '#web', title };
    expect(await fixture.post('/api/agent/tasks/start', runner, body)).toMatchObject({
        body: { state: 'held' },
    });
    const reply = await fixture.post('/api/agent/tasks/start', runner, body);
    expect(reply).toMatchObject({ body: { state: 'started' }, status: 200 });
    return (reply.body as { task: { shortId: string } }).task.shortId;
}
