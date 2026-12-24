import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { AgentCommand, CrewFinish } from '@haus/api';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { settleCrewTurn } from '../src/tasks/crew-finish.ts';
import { readTurnSteerer } from '../src/tasks/task-steerer.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { type Crew, crewTasks } from './crew-task.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

const fixture = agentCreationFixture();
let connection: HausConnection;
let orbit: { token: string };
const { call, post, readTask, startCrew, takeQueuedTurn } = crewTasks(fixture, () => orbit);

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
    orbit = await fixture.mintRunner('run_crew_finish_orbit');
});

afterAll(async () => {
    await connection?.close();
});

test('a crew turn that posts and settles sends its Captain one finish with a non-consuming preview', async () => {
    const crew = await startCrew('Audit the member directory copy.');
    const runId = await takeQueuedTurn(crew);
    await post(crew, runId, 'Audited it; two labels need a rename.');
    await settle(crew, runId, 'completed');
    await settle(crew, runId, 'completed');
    expect(await finishesOf(crew)).toEqual([
        {
            ending: 'finished',
            id: `crew-finish:${crew.id}:${runId}`,
            issueCodes: [],
            latestMessage: 'Audited it; two labels need a rename.',
            latestMessageTruncated: false,
            messageCount: 1,
            taskShortId: crew.shortId,
            title: expect.any(String),
        },
    ]);
});

test('a completed crew turn with zero messages skips crew_finish, while a failure still wakes its Captain', async () => {
    const crew = await startCrew('Wait on a follow-up.');
    const quietRun = await takeQueuedTurn(crew);
    await settle(crew, quietRun, 'completed');
    await settle(crew, 'run_quiet_failed', 'failed');
    expect(await finishesOf(crew)).toEqual([
        {
            ending: 'failed',
            id: `crew-finish:${crew.id}:run_quiet_failed`,
            issueCodes: [],
            messageCount: 0,
            taskShortId: crew.shortId,
            title: expect.any(String),
        },
    ]);
});

test('a person steering a Task keeps its turns from the Captain until the Captain writes again', async () => {
    const crew = await startCrew('Profile the nightly export.');
    const briefRun = await takeQueuedTurn(crew);
    await say(crew, 'Can you also check the index?');
    await post(crew, briefRun, 'Profiled it; the sort spills to disk.');
    await settle(crew, briefRun, 'completed');
    const personRun = await takeQueuedTurn(crew);
    await post(crew, personRun, 'Checked the index; it is already covering.');
    await settle(crew, personRun, 'completed');
    await settle(crew, 'run_person_child_woke', 'failed');
    const heard = [`crew-finish:${crew.id}:${briefRun}`];
    expect((await finishesOf(crew)).map((item) => item.id)).toEqual(heard);

    const sent = await call(orbit, '/api/agent/tasks/send', {
        body: 'Raise work_mem for the sort.',
        delivery: 'queue',
        task: crew.shortId,
    });
    expect(sent.status).toBe(200);
    const captainRun = await takeQueuedTurn(crew);
    await post(crew, captainRun, 'Raised it; the sort stays in memory.');
    await settle(crew, captainRun, 'completed');
    await settle(crew, 'run_captain_stop', 'interrupted');
    await settle(crew, 'run_reminder_woke', 'failed');
    expect((await finishesOf(crew)).map((item) => item.id)).toEqual([
        ...heard,
        `crew-finish:${crew.id}:${captainRun}`,
        `crew-finish:${crew.id}:run_reminder_woke`,
    ]);
});

test('a message from the Captain in the same turn as a person’s still reports', async () => {
    const crew = await startCrew('Check the invoice totals.');
    await takeQueuedTurn(crew);
    await call(orbit, '/api/agent/tasks/send', {
        body: 'Cover the refunds too.',
        delivery: 'queue',
        task: crew.shortId,
    });
    await say(crew, 'And the credit notes.');
    const runId = await takeQueuedTurn(crew);
    await post(crew, runId, 'All three add up.');
    await settle(crew, runId, 'completed');
    expect((await finishesOf(crew)).map((item) => item.id)).toEqual([
        `crew-finish:${crew.id}:${runId}`,
    ]);
});

test('a Task that @mentions a person reads Idle and its turn finishes', async () => {
    const crew = await startCrew('Ship the avatar upload flow.');
    const runId = await takeQueuedTurn(crew);
    await post(crew, runId, '@ada The upload works. Ship it behind the flag?');
    expect((await readTask(crew)).activity).toBe('idle');
    await settle(crew, runId, 'completed');
    expect((await finishesOf(crew)).map((item) => item.ending)).toEqual(['finished']);
});

test('finishes from several Tasks of one Captain ride one run', async () => {
    const first = await startCrew('Patch the login bug.');
    const second = await startCrew('Patch the logout bug.');
    for (const crew of [first, second]) {
        const runId = await takeQueuedTurn(crew);
        await post(crew, runId, `Done with ${crew.shortId}.`);
        await settle(crew, runId, 'completed');
    }
    await fixture.harness.sql`
        update agent_inbox set state = 'seen', seen_at = now()
        where agent_id = ${fixture.orbitAgentId} and source <> 'crew_finish' and state = 'queued'
    `;
    const runner = new RecordingRunner();
    runner.attach(fixture.orbitAgentId);
    const transport = { isOnline: () => true, send: () => true };
    const delivery = new AgentDelivery(connection.db, transport, undefined, runner);
    await delivery.dispatchAgent(fixture.orbitAgentId, fixture.serverId);
    const start = runner.starts()[0] as Extract<AgentCommand, { type: 'start' }> | undefined;
    const shortIds = (start?.crewFinishes ?? []).map((item) => item.taskShortId);
    expect(shortIds).toEqual(expect.arrayContaining([first.shortId, second.shortId]));
    expect(start).toMatchObject({ chatId: null, inboxDelivery: 'concrete' });
});

test('an Issue assigned to a Task wakes the Task agent; its own edits wake no one, and its finish names the Issue', async () => {
    const filed = await call(orbit, '/api/agent/issues/create', { title: 'Rotate the API key' });
    const { code } = filed.body.issue as { code: string };
    const [stored] = (await fixture.harness.sql`
        select id from issues where title = 'Rotate the API key'
    `) as { id: string }[];
    const issue = { code, id: stored?.id ?? '' };
    const crew = await startCrew('Rotate the API key.', issue.code);
    const runId = await takeQueuedTurn(crew);
    await fixture.owner.trpc.issue.comment.mutate({
        body: 'Use the new vault path.',
        issueId: issue.id,
        serverId: fixture.serverId,
    });
    expect(await issueItems(crew.agentId)).toEqual(['issue_event']);
    const [personComment] = (await fixture.harness.sql`
        select id from issue_comments where issue_id = ${issue.id}
    `) as { id: string }[];
    const heardFromPerson = [`issue-event:${issue.id}:${personComment?.id}`];
    expect(await issueKeys(fixture.orbitAgentId)).toEqual(heardFromPerson);
    const asTask = await fixture.mintRunner(runId, crew.agentId, crew.chatId, false);
    const moved = await call(asTask, '/api/agent/issues/update', {
        code: issue.code,
        state: 'in_progress',
    });
    expect(moved.status).toBe(200);
    expect(await issueKeys(fixture.orbitAgentId)).toEqual(heardFromPerson);
    await post(crew, runId, 'Started rotating the API key.');
    await settle(crew, runId, 'completed');
    expect((await finishesOf(crew)).map((item) => item.issueCodes)).toEqual([[issue.code]]);
});

async function issueKeys(agentId: string) {
    const rows = (await fixture.harness.sql`
        select dedupe_key from agent_inbox
        where agent_id = ${agentId} and source in ('issue_assignment', 'issue_event')
            and state = 'queued'
        order by dedupe_key
    `) as { dedupe_key: string }[];
    return rows.map((row) => row.dedupe_key);
}

async function issueItems(agentId: string) {
    const rows = (await fixture.harness.sql`
        select source from agent_inbox
        where agent_id = ${agentId} and source in ('issue_assignment', 'issue_event')
            and state = 'queued'
    `) as { source: string }[];
    return rows.map((row) => row.source);
}

async function finishesOf(crew: Crew) {
    const rows = (await fixture.harness.sql`
        select content from agent_inbox
        where agent_id = ${fixture.orbitAgentId} and source = 'crew_finish'
        order by created_at
    `) as { content: string }[];
    return rows
        .map((row) => JSON.parse(row.content) as CrewFinish)
        .filter((item) => item.taskShortId === crew.shortId);
}

function ids(crew: Crew) {
    return { agentId: crew.agentId, serverId: fixture.serverId };
}

async function say(crew: Crew, content: string) {
    await fixture.owner.trpc.chat.send.mutate({
        chatId: crew.chatId,
        content,
        nonce: createOpaqueId('non'),
        serverId: fixture.serverId,
    });
}

async function settle(crew: Crew, runId: string, status: 'completed' | 'failed' | 'interrupted') {
    await connection.db.transaction(async (tx) => {
        const run = { ...ids(crew), runId };
        const steerer = await readTurnSteerer(tx, run);
        await settleCrewTurn(tx, { ...run, status, steerer });
    });
}

test('only the final answer to a unique crew origin in the finish run archives it, and follow-up restores it', async () => {
    const serverId = fixture.serverId;
    const origin = await fixture.owner.trpc.chat.send.mutate({
        serverId,
        chatId: fixture.channelId,
        content: 'Review the chart.',
        nonce: 'chart-request',
    });
    const crew = await startCrew('Review the chart.');
    await fixture.harness
        .sql`update tasks set origin_chat_id=${fixture.channelId},origin_message_id=${origin.message.id} where id=${crew.id}`;
    const runId = await takeQueuedTurn(crew);
    await post(crew, runId, 'Verified the chart.');
    await settle(crew, runId, 'completed');
    const send = async (done: boolean) => {
        const request = {
            target: '#product',
            content: 'Chart checked.',
            done,
            nonce: createOpaqueId('non'),
            replyToMessageId: origin.message.id,
        };
        const first = await call(orbit, '/api/agent/messages/send', request);
        const sent =
            first.body.state === 'held'
                ? await call(orbit, '/api/agent/messages/send', request)
                : first;
        expect(sent.body).toMatchObject({ state: 'sent' });
    };
    await send(true);
    expect((await readTask(crew)).archivedAt).toBeNull();
    await fixture.harness
        .sql`update agent_inbox set run_id='run_crew_finish_orbit',state='accepted',accepted_at=now() where agent_id=${fixture.orbitAgentId} and dedupe_key=${'crew-finish:' + crew.id + ':' + runId}`;
    await send(false);
    expect((await readTask(crew)).archivedAt).toBeNull();
    await send(true);
    expect((await readTask(crew)).archivedAt).not.toBeNull();
    await fixture.owner.trpc.chat.send.mutate({
        serverId,
        chatId: crew.chatId,
        content: 'Check mobile too.',
        nonce: 'chart-mobile',
    });
    expect((await readTask(crew)).archivedAt).toBeNull();
});
