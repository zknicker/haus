import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation-fixture.ts';

const fixture = agentCreationFixture();
let beaUserId: string;

beforeAll(async () => {
    const bea = await fixture.signIn('user_task_person_bea', ['bea-task-person@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'bea-task-person@haus.test',
        serverId: fixture.serverId,
    });
    await bea.trpc.invitation.accept.mutate({ token });
    beaUserId = await fixture.readUserId('user_task_person_bea');
});

test('the prompt is its first message and first turn, and the person is its starter', async () => {
    const request = {
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Find why the nightly export is slow',
        requestId: 'req-person-start',
        serverId: fixture.serverId,
    };
    const { task } = await fixture.owner.trpc.task.start.mutate(request);
    expect(task).toMatchObject({
        captainId: null,
        computerId: fixture.computerId,
        createdBy: { kind: 'user', userId: fixture.ownerUserId },
        title: 'Find why the nightly export is slow',
        titleCustom: false,
    });
    expect((await fixture.owner.trpc.task.start.mutate(request)).task.id).toBe(task.id);
    const page = await fixture.owner.trpc.chat.messages.query({
        chatId: task.chatId ?? '',
        serverId: fixture.serverId,
    });
    expect(page.messages.map((message) => message.content)).toEqual([request.prompt]);
    expect(
        await fixture.harness.sql`
            select source, state from agent_inbox where agent_id = ${task.agentId}
        `
    ).toEqual([{ source: 'human', state: 'queued' }]);
    const detail = await fixture.owner.trpc.task.get.query({
        serverId: fixture.serverId,
        taskId: task.id,
    });
    expect(detail.followed).toBe(true);
});

test('a person’s Task needs a Device they attached or a Shared one', async () => {
    await fixture.harness.sql`
        update computers set attached_by_user_id = ${beaUserId}
        where id = ${fixture.computerId}
    `;
    await expect(
        fixture.owner.trpc.task.start.mutate({
            computerId: fixture.computerId,
            model: 'gpt-5.6-sol',
            projectId: fixture.channelId,
            prompt: 'Not on my Machine',
            requestId: 'req-person-refused',
            serverId: fixture.serverId,
        })
    ).rejects.toThrow('You can start a Task only on a Device you attached, or one that is Shared.');
    await fixture.harness.sql`
        update computers set agent_access_scope = 'shared' where id = ${fixture.computerId}
    `;
    const shared = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'On a Shared Machine',
        requestId: 'req-person-shared',
        serverId: fixture.serverId,
    });
    expect(shared.task.computerId).toBe(fixture.computerId);
    await fixture.harness.sql`
        update computers set agent_access_scope = 'private', attached_by_user_id = ${fixture.ownerUserId}
        where id = ${fixture.computerId}
    `;
});
