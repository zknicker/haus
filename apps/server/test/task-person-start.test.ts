import { afterAll, beforeAll, expect, test } from 'bun:test';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { readRunnerSessionPolicy } from '../src/server-agents/agent-session-policy.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';

const fixture = agentCreationFixture();
let beaUserId: string;
let connection: HausConnection;

afterAll(async () => {
    await connection?.close();
});

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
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

test('a person starts a Task under a Captain, which carries its rules and stays theirs', async () => {
    const { serverId } = fixture;
    const { task } = await fixture.owner.trpc.task.start.mutate({
        captainId: fixture.orbitAgentId,
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Tidy the release notes',
        requestId: 'req-person-captain',
        serverId,
    });
    expect(task).toMatchObject({
        captainId: fixture.orbitAgentId,
        createdBy: { kind: 'user', userId: fixture.ownerUserId },
    });
    const detail = await fixture.owner.trpc.task.get.query({ serverId, taskId: task.id });
    expect(detail.followed).toBe(true);
    expect(
        await fixture.harness.sql`
            select 1 from agent_task_follows
            where agent_id = ${fixture.orbitAgentId} and task_chat_id = ${task.chatId} and followed
        `
    ).toEqual([]);
    expect(
        await fixture.harness.sql`
            select 1 from agent_inbox
            where agent_id = ${fixture.orbitAgentId} and chat_id = ${task.chatId}
        `
    ).toEqual([]);
    const policy = await readRunnerSessionPolicy(connection.db, {
        agentId: task.agentId ?? '',
        serverId,
    });
    expect(policy.rulePaths).toContain('agents/orbit/WORKER.md');
    expect(policy.task).toMatchObject({ captainHandle: 'orbit', startedByPerson: true });
});

test('a person start refuses an agent that is not an active Captain of this Server', async () => {
    const { serverId } = fixture;
    const start = {
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Tidy the changelog',
        serverId,
    };
    const crew = await fixture.owner.trpc.task.start.mutate({
        ...start,
        requestId: 'req-person-plain',
    });
    const retired = await fixture.createAgent('Rook', 'rook');
    await fixture.owner.trpc.agent.delete.mutate({
        agentId: retired,
        confirmation: 'Rook',
        serverId,
    });
    const offsite = await fixture.seedOffsiteAgent('offsite');
    for (const captainId of [crew.task.agentId ?? '', retired, offsite]) {
        await expect(
            fixture.owner.trpc.task.start.mutate({
                ...start,
                captainId,
                requestId: `req-person-${captainId}`,
            })
        ).rejects.toThrow('That Captain is not active on this Server, so no Task started.');
    }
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
