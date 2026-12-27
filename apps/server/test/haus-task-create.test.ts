import { expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestProject } from './project.fixture.ts';

const fixture = agentCreationFixture();

function refusedWith(code: string) {
    return expect.objectContaining({ data: expect.objectContaining({ project: { code } }) });
}

async function channelMessageCount(chatId: string) {
    const [row] = (await fixture.harness.sql`
        select count(*)::int as count from chat_messages where chat_id = ${chatId}
    `) as { count: number }[];
    return row?.count;
}

test('a person files a Task with no origin, wakes nobody, and nothing posts in a channel', async () => {
    const { harness, owner, serverId } = fixture;
    const before = await channelMessageCount(fixture.channelId);

    const { task } = await owner.trpc.task.create.mutate({
        description: 'The nightly export stopped on Tuesday.',
        projectId: fixture.projectId,
        serverId,
        title: 'Restart the nightly export',
    });

    expect(task).toMatchObject({
        archivedAt: null,
        createdBy: { kind: 'user', userId: fixture.ownerUserId },
        description: 'The nightly export stopped on Tuesday.',
        origin: null,
        projectId: fixture.projectId,
        shortId: expect.stringMatching(/^[0-9a-hjkmnp-tv-z]{8}$/u),
        title: 'Restart the nightly export',
        version: 1,
    });
    expect(await channelMessageCount(fixture.channelId)).toBe(before);
    expect(
        await harness.sql`
            select
                (select kind from chats where id = ${task.chatId}) as kind,
                (select count(*)::int from task_follows
                    where task_chat_id = ${task.chatId} and user_id = ${fixture.ownerUserId}
                        and followed) as filer,
                (select count(*)::int from agent_inbox
                    where agent_id = ${fixture.orbitAgentId}
                        and source in ('issue_assignment', 'issue_event'))
                    as assignments
        `
    ).toEqual([{ assignments: 0, filer: 1, kind: 'task' }]);
    const page = await owner.trpc.chat.messages.query({ chatId: fixture.channelId, serverId });
    expect(page.tasks.some((preview) => preview.taskId === task.id)).toBe(false);
});

test('filing refuses a channel in place of a Project', async () => {
    const { owner, serverId } = fixture;
    await expect(
        owner.trpc.task.create.mutate({ projectId: fixture.channelId, serverId, title: 'Nowhere' })
    ).rejects.toThrow('That Project does not exist on this Server.');
});

test('a Project with home Agents refuses archive and delete with PROJECT_HAS_AGENTS', async () => {
    const { harness, owner, serverId } = fixture;
    const ops = await createTestProject(owner, {
        homeAgentIds: [fixture.peerAgentId],
        name: 'ops',
        serverId,
    });
    const target = { projectId: ops.id, serverId };

    await expect(owner.trpc.project.archive.mutate(target)).rejects.toEqual(
        refusedWith('PROJECT_HAS_AGENTS')
    );
    await expect(
        owner.trpc.project.delete.mutate({ ...target, confirmation: 'ops' })
    ).rejects.toThrow('Captains live in this Project: @peer. Move them to another Project first.');
    expect(
        (await owner.trpc.project.list.query({ serverId })).find(({ id }) => id === ops.id)
            ?.homeAgentIds
    ).toEqual([fixture.peerAgentId]);

    await harness.sql`update agents set home_project_id = ${fixture.projectId} where id = ${fixture.peerAgentId}`;
    await expect(owner.trpc.project.archive.mutate(target)).resolves.toMatchObject({
        project: { archivedAt: expect.any(String), id: ops.id },
    });
});
