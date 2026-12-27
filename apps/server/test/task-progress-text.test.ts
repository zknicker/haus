import { afterAll, beforeAll, expect, test } from 'bun:test';
import { countUnreadInboxRows } from '../src/chats/unread-chat-count.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { messageCreatedTopic, taskTurnSettledTopic } from '../src/realtime/topics.ts';
import { type NotificationFixture, startNotificationFixture } from './notification.fixture.ts';
import { createTestProject } from './project.fixture.ts';
import { deviceToken, FakePushSender } from './push-fake-sender.ts';
import { captureTopic } from './realtime-capture.ts';
import { taskTurns } from './task-turn.fixture.ts';

const sender = new FakePushSender();
const adaToken = deviceToken('a1');
const boToken = deviceToken('b2');
const cut = { failureKind: 'update', status: 'interrupted' } as const;
let fixture: NotificationFixture;

beforeAll(async () => {
    fixture = await startNotificationFixture({ pushReadGraceMs: 0, pushSender: sender });
    for (const [client, token] of [
        [fixture.owner, adaToken],
        [fixture.peer, boToken],
    ] as const) {
        await client.trpc.push.registerDevice.mutate({
            bundleId: 'chat.haus.ios',
            environment: 'sandbox',
            token,
        });
    }
});

afterAll(async () => {
    await fixture.close();
});

test('text shows in the chat uncounted while the turn runs, and its last one counts and pushes once at the end', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    const badge = await badgeOf();
    const first = await task.write(runId, 'Reading the exporter.');
    const last = await task.write(runId, 'Halved the export time.');
    expect(await transcript(task.chatId)).toEqual([
        'Reading the exporter.',
        'Halved the export time.',
    ]);
    expect(await counted(task)).toEqual({ detail: 0, preview: null });
    expect(await badgeOf()).toBe(badge);

    const created = captureTopic(messageCreatedTopic);
    await task.turns.end(runId);
    expect(await created.next()).toMatchObject({
        messageId: last,
        progress: false,
        taskId: task.id,
    });
    created.stop();
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
    expect(await badgeOf()).toBe(badge + 1);
    expect(await pushed(last, 1)).toEqual([[adaToken, 'reply']]);
    expect(await pushed(first, 0)).toEqual([]);
});

test('a stopped turn counts its last text and pushes it once', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    await task.write(runId, 'Reading the exporter.');
    const last = await task.write(runId, 'Changing the query next.');
    await task.turns.delivery.stop({ agentId: task.agentId, serverId: fixture.serverId });
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
    expect(await pushed(last, 1)).toEqual([[adaToken, 'reply']]);
});

test('a failed turn counts its last text and pushes only the failure to the person steering it', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    const last = await task.write(runId, 'Changing the query next.');
    await task.turns.fail(runId, { outputProduced: true });
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
    expect((await sender.sentFor(runId, 1)).map((push) => push.device.token)).toEqual([adaToken]);
    expect(await pushed(last, 0)).toEqual([]);
});

test('a last text read in the open chat neither counts nor pushes', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    const last = await task.write(runId, 'Halved the export time.');
    await fixture.owner.trpc.chat.markRead.mutate({
        chatId: task.chatId,
        sequence: 2,
        serverId: fixture.serverId,
    });
    await task.turns.end(runId);
    expect(await counted(task)).toEqual({ detail: 0, preview: null });
    expect(await pushed(last, 0)).toEqual([]);
});

test('a Task started directly counts its last text and leaves the notification to its finished turn', async () => {
    const task = await startTask({ fromMessage: false });
    const runId = await task.turns.start();
    const last = await task.write(runId, 'Halved the export time.');
    const settled = captureTopic(taskTurnSettledTopic);
    await task.turns.end(runId);
    expect(await settled.next((event) => event.runId === runId)).toMatchObject({
        messageIds: [last],
        outcome: 'finished',
    });
    settled.stop();
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
    expect(await pushed(last, 0)).toEqual([]);
});

test('a mention counts and pushes at once, and never again when its text ends the turn', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    await fixture.peer.trpc.chat.markRead.mutate({
        chatId: task.chatId,
        sequence: 1,
        serverId: fixture.serverId,
    });
    const mention = `[@Bo](user://${fixture.peerUserId}) which region first?`;
    const early = await task.write(runId, mention);
    expect(await pushed(early, 1)).toEqual([[boToken, 'mention']]);
    expect(await counted(task, fixture.peer)).toEqual({ detail: 1, preview: [early] });
    expect(await counted(task)).toEqual({ detail: 0, preview: null });

    const last = await task.write(runId, mention);
    expect(await pushed(last, 1)).toEqual([[boToken, 'mention']]);
    await task.turns.end(runId);
    expect(await pushed(last, 2)).toEqual([
        [boToken, 'mention'],
        [adaToken, 'reply'],
    ]);
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
});

test('a message sent with haus counts and pushes at once, and stands as the last word of its turn', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    const text = await task.write(runId, 'Halved the export time.');
    const sent = await task.write(runId, 'Here is the chart.', { spoken: false });
    expect(await counted(task)).toEqual({ detail: 1, preview: [sent] });
    expect(await pushed(sent, 1)).toEqual([[adaToken, 'reply']]);
    await task.turns.end(runId);
    expect(await counted(task)).toEqual({ detail: 1, preview: [sent] });
    expect(await pushed(text, 0)).toEqual([]);
});

test('a turn an update cut stays quiet until the turn that continues it ends, even a silent one', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    const last = await task.write(runId, 'Changing the query next.');
    await task.turns.end(runId, cut);
    expect(await counted(task)).toEqual({ detail: 0, preview: null });
    const next = await task.turns.start();
    await task.turns.end(next);
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
    expect(await pushed(last, 1)).toEqual([[adaToken, 'reply']]);
});

test('stopping or resetting a Task between a cut turn and its continuation counts the last text', async () => {
    for (const end of ['stop', 'reset'] as const) {
        const task = await startTask({ fromMessage: true });
        const runId = await task.turns.start();
        const last = await task.write(runId, 'Changing the query next.');
        await task.turns.end(runId, cut);
        const agent = { agentId: task.agentId, serverId: fixture.serverId };
        await (end === 'stop'
            ? task.turns.delivery.stop(agent)
            : task.turns.delivery.reset({ ...agent, kind: 'session' }));
        expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
        expect(await pushed(last, 1)).toEqual([[adaToken, 'reply']]);
    }
});

test('a run a restarted runner takes up again still counts its last text when it ends', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    const last = await task.write(runId, 'Changing the query next.');
    await task.turns.delivery.onRunnerReconnect();
    await task.turns.end(task.turns.runner.starts().at(-1)?.runId ?? '');
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
});

test('archiving a Task mid-turn pushes nothing, and it counts its last text once restored', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    const last = await task.write(runId, 'Changing the query next.');
    const target = async () => {
        const read = { serverId: fixture.serverId, taskId: task.id };
        const { version } = await fixture.owner.trpc.task.get.query(read);
        return { ...read, expectedVersion: version };
    };
    await fixture.owner.trpc.task.archive.mutate(await target());
    expect(await pushed(last, 0)).toEqual([]);
    await fixture.owner.trpc.task.unarchive.mutate(await target());
    expect(await counted(task)).toEqual({ detail: 1, preview: [last] });
});

test('text that lands after its run ended counts at once', async () => {
    const task = await startTask({ fromMessage: true });
    const runId = await task.turns.start();
    await task.turns.end(runId);
    const late = await task.write(runId, 'Halved the export time.');
    expect(await counted(task)).toEqual({ detail: 1, preview: [late] });
});

async function startTask({ fromMessage }: { fromMessage: boolean }) {
    const { harness, owner, serverId } = fixture;
    const name = createOpaqueId('ops').toLowerCase();
    const { id: projectId } = await createTestProject(owner, { name, serverId });
    const [computer] = (await harness.sql`select id from computers`) as { id: string }[];
    const computerId = computer?.id ?? '';
    const { task } = await owner.trpc.task.start.mutate({
        computerId,
        model: 'gpt-5.6-sol',
        projectId,
        prompt: 'Speed up the nightly export',
        requestId: createOpaqueId('req'),
        serverId,
    });
    const agentId = task.agentId ?? '';
    const chatId = task.chatId ?? '';
    if (fromMessage) {
        const channelId = await fixture.createChannel(name);
        const { message } = await owner.trpc.chat.send.mutate({
            chatId: channelId,
            content: 'The nightly export is slow.',
            nonce: createOpaqueId('non'),
            serverId,
        });
        await harness.sql`
            update tasks set origin_chat_id = ${channelId}, origin_message_id = ${message.id}
            where id = ${task.id}
        `;
    }
    const write = async (runId: string, content: string, { spoken = true } = {}) => {
        const runner = await fixture.mintRunner(agentId, runId, chatId);
        const response = await fetch(new URL('/api/agent/messages/send', harness.url), {
            body: JSON.stringify({
                content,
                nonce: createOpaqueId('non'),
                spoken,
                target: `task:${task.shortId}`,
            }),
            headers: {
                authorization: `Bearer ${runner.token}`,
                'content-type': 'application/json',
            },
            method: 'POST',
        });
        const body = (await response.json()) as { message?: { id: string } };
        expect(body).toMatchObject({ state: 'sent' });
        return body.message?.id ?? '';
    };
    return {
        agentId,
        chatId,
        id: task.id,
        turns: taskTurns(fixture.database.db, { agentId, computerId, serverId }),
        write,
    };
}

async function counted(task: { chatId: string; id: string }, client = fixture.owner) {
    const { serverId } = fixture;
    const detail = await client.trpc.task.get.query({ serverId, taskId: task.id });
    const { previews } = await client.trpc.chat.unreadPreviews.query({ serverId });
    const preview = previews.find((row) => row.chatId === task.chatId);
    return {
        detail: detail.unreadCount,
        preview: preview?.messages.map((message) => message.id) ?? null,
    };
}

async function badgeOf() {
    return await countUnreadInboxRows(fixture.database.db, fixture.ownerUserId);
}

async function transcript(chatId: string) {
    const page = await fixture.owner.trpc.chat.messages.query({
        chatId,
        limit: 10,
        serverId: fixture.serverId,
    });
    return page.messages.slice(1).map((message) => message.content);
}

async function pushed(messageId: string, expected: number) {
    const pushes = await sender.sentFor(messageId, expected);
    return pushes.map((push) => [push.device.token, push.payload.reason]);
}
