import { beforeAll, expect, test } from 'bun:test';
import { agentIssueSingleResponseSchema } from '@haus/api';
import { idlePickupKey } from '../src/issues/idle-issue-pickup.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
beforeAll(async () => {
    orbit = await fixture.mintRunner('run_issue_activity');
});

async function post(path: string, body: unknown) {
    const response = await fetch(new URL(path, fixture.harness.url), {
        method: 'POST',
        headers: { authorization: `Bearer ${orbit.token}`, 'content-type': 'application/json' },
        body: JSON.stringify(body),
    });
    expect(response.status).toBe(200);
    return (await response.json()) as unknown;
}

const activity = () => fixture.owner.trpc.issue.activity.query({ serverId: fixture.serverId });

test('shows a start once with its real brief, scoped to a member who can see the Task', async () => {
    const { issue } = agentIssueSingleResponseSchema.parse(
        await post('/api/agent/issues/create', { title: 'Trace missing reports' })
    );
    const brief = 'Check token expiry so reports stay current.';
    await post('/api/agent/tasks/start', { machine: fixture.computerId, issue: issue.code, brief });
    await expect(
        fixture.outsider.trpc.issue.activity.query({ serverId: fixture.serverId })
    ).rejects.toThrow();
    const entries = await activity();
    expect(
        entries
            .filter((row) => row.code === issue.code)
            .map((row) => row.kind)
            .sort()
    ).toEqual(['move', 'start']);
    expect(entries.find((row) => row.kind === 'start')).toMatchObject({
        kind: 'start',
        agentId: fixture.orbitAgentId,
        code: issue.code,
        task: { brief, title: 'Trace missing reports' },
    });
});

test('a queued pickup stays quiet until served and stays visible after a lane change', async () => {
    const { serverId, channelId, orbitAgentId } = fixture;
    const { issue } = await fixture.owner.trpc.issue.create.mutate({
        serverId,
        projectId: channelId,
        title: 'Check deadline',
    });
    const key = idlePickupKey(issue.id, 1);
    await fixture.harness
        .sql`insert into agent_inbox (id,server_id,agent_id,source,dedupe_key,content)
 values ('inb_0123456789abcdef',${serverId},${orbitAgentId},'issue_assignment',${key},'{}')`;
    expect((await activity()).some((item) => item.code === issue.code)).toBe(false);
    await fixture.harness
        .sql`update agent_inbox set served_at=now(),state='served',run_id='run_issue_activity' where id='inb_0123456789abcdef'`;
    expect((await activity())[0]).toMatchObject({ code: issue.code, kind: 'pickup' });
    await post('/api/agent/issues/update', { code: issue.code, state: 'in_progress' });
    expect((await activity()).filter((item) => item.code === issue.code)).toMatchObject([
        { kind: 'move', to: 'in_progress' },
        { kind: 'pickup' },
    ]);
});
