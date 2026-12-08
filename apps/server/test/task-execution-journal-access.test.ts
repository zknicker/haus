import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import type { HausClient } from './haus-client.ts';

const fixture = agentCreationFixture();
let bea: HausClient;
let beaUserId: string;
let taskAgentId: string;
let taskId: string;

beforeAll(async () => {
    bea = await fixture.signIn('user_task_journal_bea', ['bea-task-journal@haus.test']);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email: 'bea-task-journal@haus.test',
        serverId: fixture.serverId,
    });
    await bea.trpc.invitation.accept.mutate({ token });
    beaUserId = await fixture.readUserId('user_task_journal_bea');
    const { task } = await fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId: fixture.channelId,
        prompt: 'Profile the nightly export',
        requestId: 'req-task-journal-access',
        serverId: fixture.serverId,
    });
    taskAgentId = task.agentId ?? '';
    taskId = task.id;
});

test('a member outside the Task chat cannot read its journal', async () => {
    await expect(
        bea.trpc.agent.executionJournal.query({
            agentId: taskAgentId,
            runId: 'run_task',
            serverId: fixture.serverId,
        })
    ).rejects.toThrow(/Owner or Admin, or a reader of the Task chat/);
});

test('a reader of the Task chat reads and watches its agent journal', async () => {
    await fixture.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${fixture.serverId}, ${fixture.channelId}, ${beaUserId})
    `;
    const input = { agentId: taskAgentId, runId: 'run_task', serverId: fixture.serverId };
    await expect(bea.trpc.agent.executionJournal.query(input)).resolves.toMatchObject({
        status: 'missing',
    });
    await expect(
        bea.trpc.agent.executionOutlines.query({
            agentId: taskAgentId,
            runIds: ['run_task'],
            serverId: fixture.serverId,
        })
    ).resolves.toEqual({ outlines: [{ runId: 'run_task', status: 'missing' }] });
    const started = Promise.withResolvers<'started'>();
    const subscription = bea.trpc.agent.onExecutionJournal.subscribe(input, {
        onData: () => undefined,
        onError: (error) => started.reject(error),
        onStarted: () => started.resolve('started'),
    });
    expect(await started.promise).toBe('started');
    subscription.unsubscribe();
});

test('a plain member still cannot read a Captain journal', async () => {
    await expect(
        bea.trpc.agent.executionJournal.query({
            agentId: fixture.orbitAgentId,
            runId: 'run_captain',
            serverId: fixture.serverId,
        })
    ).rejects.toThrow(/Owner or Admin/);
});

test('a Task detail names the run its agent is working on', async () => {
    const detail = await bea.trpc.task.get.query({ serverId: fixture.serverId, taskId });
    expect(detail.activeRunId).toBeNull();
    await fixture.harness.sql`
        update agent_delivery
        set active_run_id = 'run_task_live', active_run_computer_id = ${fixture.computerId},
            active_run_runtime_id = 'codex', active_run_model_id = 'gpt-5.6-sol',
            active_run_reasoning_effort = 'default'
        where agent_id = ${taskAgentId}
    `;
    const working = await bea.trpc.task.get.query({ serverId: fixture.serverId, taskId });
    expect(working.activeRunId).toBe('run_task_live');
});
