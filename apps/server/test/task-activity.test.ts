import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import { type Crew, crewTasks } from './crew-task.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
const { call, post, readTask, startCrew, takeQueuedTurn } = crewTasks(fixture, () => orbit);

beforeAll(async () => {
    orbit = await fixture.mintRunner('run_task_activity_orbit');
});

test('a Task whose last turn failed reads Failed while its steer waits out the backoff', async () => {
    const crew = await startCrew('Sign off on the polish list.');
    expect((await readTask(crew)).activity).toBe('working');
    await fail(crew, { retryAfter: '5 minutes' });
    expect((await readTask(crew)).activity).toBe('failed');
    await fail(crew, { paused: true, retryAfter: null });
    expect((await readTask(crew)).activity).toBe('failed');
    const runId = await takeQueuedTurn(crew);
    await fixture.harness.sql`
        update agent_delivery set
            active_run_id = ${runId},
            active_run_computer_id = ${fixture.computerId},
            active_run_runtime_id = 'codex',
            active_run_model_id = 'gpt-5',
            active_run_reasoning_effort = 'default'
        where agent_id = ${crew.agentId}
    `;
    expect((await readTask(crew)).activity).toBe('working');
});

test('once the backoff passes, the retry waits on an offline Machine', async () => {
    const crew = await startCrew('Reindex the archive.');
    await fail(crew, { retryAfter: '-1 minute' });
    expect((await readTask(crew)).activity).toBe('working');
    await setMachineHealth('offline');
    try {
        expect((await readTask(crew)).activity).toBe('waiting');
    } finally {
        await setMachineHealth('healthy');
    }
});

test('a Captain’s message after a failed turn reads Working once the backoff passes', async () => {
    const crew = await startCrew('Trim the onboarding copy.');
    await takeQueuedTurn(crew);
    await fail(crew, { retryAfter: '-1 minute' });
    expect((await readTask(crew)).activity).toBe('failed');
    const sent = await call(orbit, '/api/agent/tasks/send', {
        body: 'Try the shorter variant.',
        delivery: 'queue',
        task: crew.shortId,
    });
    expect(sent.status).toBe(200);
    expect((await readTask(crew)).activity).toBe('working');
});

test('a Task whose newest message @mentions a person reads Idle, and Failed after a failed turn', async () => {
    const crew = await startCrew('Pick the launch date.');
    const runId = await takeQueuedTurn(crew);
    await post(crew, runId, '@ada Tuesday or Thursday?');
    expect((await readTask(crew)).activity).toBe('idle');
    await fail(crew, { retryAfter: '5 minutes' });
    expect((await readTask(crew)).activity).toBe('failed');
    await fail(crew, { retryAfter: '-1 minute' });
    expect((await readTask(crew)).activity).toBe('failed');
});

async function fail(crew: Crew, hold: { paused?: boolean; retryAfter: string | null }) {
    const pausedAt = hold.paused ? new Date() : null;
    await fixture.harness.sql`
        insert into agent_delivery (agent_id, server_id, consecutive_failures, last_failure_at, last_failure_kind)
        values (${crew.agentId}, ${fixture.serverId}, 1, now(), 'unknown')
        on conflict (agent_id) do update
            set consecutive_failures = 1, last_failure_at = now(), last_failure_kind = 'unknown'
    `;
    await fixture.harness.sql`
        update agent_delivery set
            paused_at = ${pausedAt},
            pause_step = ${hold.paused ? 0 : null},
            retry_after = case when ${hold.retryAfter}::text is null then null
                else now() + ${hold.retryAfter}::interval end
        where agent_id = ${crew.agentId}
    `;
}

async function setMachineHealth(health: 'healthy' | 'offline') {
    await fixture.harness.sql`
        update computers set health = ${health}
        where server_id = ${fixture.serverId} and id = ${fixture.computerId}
    `;
}
