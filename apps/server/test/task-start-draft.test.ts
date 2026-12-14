import { beforeAll, describe, expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };

interface StartReply {
    code?: string;
    issue?: { code: string };
    state?: string;
    task?: { shortId: string };
}

async function call(path: string, body: unknown) {
    const response = await fetch(new URL(path, fixture.harness.url), {
        body: JSON.stringify(body),
        headers: { authorization: `Bearer ${orbit.token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    return { body: (await response.json()) as StartReply, status: response.status };
}

function ownerSays(content: string) {
    return fixture.owner.trpc.chat.send.mutate({
        chatId: fixture.channelId,
        content,
        nonce: createOpaqueId('non'),
        serverId: fixture.serverId,
    });
}

function savedDrafts() {
    return fixture.harness.sql`
        select brief, title, origin_message_id, issue, machine, request_id
        from task_start_drafts where agent_id = ${fixture.orbitAgentId}
    ` as Promise<Record<string, string | null>[]>;
}

function tasksTitled(title: string) {
    return fixture.harness.sql`
        select id, start_request_id from tasks where title = ${title}
    ` as Promise<{ id: string; start_request_id: string }[]>;
}

beforeAll(async () => {
    orbit = await fixture.mintRunner('run_task_start_draft');
});

describe('a held Task start', () => {
    test('saves its brief and flags, and --send-draft starts exactly that Task once', async () => {
        const origin = await ownerSays('@orbit the signing key leaked');
        const filed = await call('/api/agent/issues/create', { title: 'Rotate the signing key' });
        const issue = filed.body.issue?.code ?? '';
        const body = {
            brief: 'Rotate the signing key.\n\n- Update the deploy secret\n- Revoke the old key',
            from: origin.message.id,
            issue,
            machine: fixture.computerId,
            target: '#product',
            title: 'Rotate the leaked key',
        };

        expect((await call('/api/agent/tasks/start', body)).body.state).toBe('held');
        expect(await tasksTitled(body.title)).toEqual([]);
        const [draft] = await savedDrafts();
        expect(draft).toMatchObject({
            brief: body.brief,
            issue,
            machine: fixture.computerId,
            origin_message_id: origin.message.id,
            title: body.title,
        });
        expect(draft?.request_id).toMatch(/^tsr_/u);

        await ownerSays('@orbit use the new vault path');
        const sendDraft = { sendDraft: true, target: '#product' };
        expect((await call('/api/agent/tasks/start', sendDraft)).body.state).toBe('held');
        expect(await tasksTitled(body.title)).toEqual([]);
        expect(await savedDrafts()).toEqual([draft]);

        const started = await call('/api/agent/tasks/start', sendDraft);
        expect(started).toMatchObject({ body: { state: 'started' }, status: 200 });
        const tasks = await tasksTitled(body.title);
        expect(tasks).toEqual([{ id: expect.any(String), start_request_id: draft?.request_id }]);
        const task = await fixture.owner.trpc.task.get.query({
            serverId: fixture.serverId,
            shortId: started.body.task?.shortId ?? '',
        });
        expect(task).toMatchObject({
            origin: { chatId: fixture.channelId, messageId: origin.message.id },
            title: body.title,
            titleCustom: true,
        });
        const page = await fixture.owner.trpc.chat.messages.query({
            chatId: task.chatId ?? '',
            serverId: fixture.serverId,
        });
        expect(page.messages.map(({ content }) => content)).toEqual([body.brief]);
        expect(
            await fixture.harness.sql`
                select assignee_task_id from issues where title = 'Rotate the signing key'
            `
        ).toEqual([{ assignee_task_id: task.id }]);
        expect(await savedDrafts()).toEqual([]);

        const again = await call('/api/agent/tasks/start', sendDraft);
        expect(again).toMatchObject({ body: { code: 'TASK_START_DRAFT_NOT_FOUND' }, status: 404 });
        expect(await tasksTitled(body.title)).toHaveLength(1);
    });

    test('--send-draft takes no brief or flags of its own', async () => {
        const reply = await call('/api/agent/tasks/start', {
            brief: 'Something else.',
            sendDraft: true,
            target: '#product',
        });
        expect(reply).toMatchObject({ body: { code: 'INVALID_ARG' }, status: 400 });
    });

    test('--send-draft reads the draft under the Server lock, after a start that cleared it', async () => {
        await ownerSays('@orbit the cache is cold');
        const body = {
            brief: 'Warm the cache.',
            machine: fixture.computerId,
            target: '#product',
            title: 'Warm the cache',
        };
        expect((await call('/api/agent/tasks/start', body)).body.state).toBe('held');
        const locked = Promise.withResolvers<void>();
        const release = Promise.withResolvers<void>();
        const revisedStart = fixture.harness.sql.begin(async (tx) => {
            await tx`select id from servers where id = ${fixture.serverId} for update`;
            locked.resolve();
            await release.promise;
            await tx`delete from task_start_drafts where agent_id = ${fixture.orbitAgentId}`;
        });
        await locked.promise;
        const sending = call('/api/agent/tasks/start', { sendDraft: true, target: '#product' });
        await waitForServerLockWaiter();
        release.resolve();
        await revisedStart;

        expect(await sending).toMatchObject({
            body: { code: 'TASK_START_DRAFT_NOT_FOUND' },
            status: 404,
        });
        expect(await tasksTitled(body.title)).toEqual([]);
    });
});

async function waitForServerLockWaiter() {
    const deadline = performance.now() + 2000;
    while (performance.now() < deadline) {
        const [row] = (await fixture.harness.sql`
            select exists (
                select 1 from pg_stat_activity
                where datname = current_database()
                  and pid <> pg_backend_pid()
                  and wait_event_type = 'Lock'
            ) as waiting
        `) as { waiting: boolean }[];
        if (row?.waiting) {
            return;
        }
    }
    throw new Error('The start never reached the held Server lock.');
}

test('a held Issue-only start resumes from the same origin without inventing a note', async () => {
    const title = 'Reconcile yesterday’s invoices';
    const origin = await ownerSays('@orbit take care of the invoices');
    const filed = await call('/api/agent/issues/create', { title });
    const issue = filed.body.issue?.code;
    const path = '/api/agent/tasks/start';
    const target = '#product';
    const held = await call(path, {
        from: origin.message.id,
        issue,
        machine: fixture.computerId,
        target,
    });
    expect(held.body.state).toBe('held');
    expect(await tasksTitled(title)).toEqual([]);
    const started = await call(path, { sendDraft: true, target });
    expect(started.body.state).toBe('started');
    const task = await fixture.owner.trpc.task.get.query({
        serverId: fixture.serverId,
        shortId: started.body.task?.shortId ?? '',
    });
    expect(task).toMatchObject({ title, origin: { messageId: origin.message.id } });
    expect(await savedDrafts()).toEqual([]);
    expect(
        await fixture.harness.sql`select source from agent_inbox where agent_id = ${task.agentId}`
    ).toEqual([{ source: 'issue_assignment' }]);
});
