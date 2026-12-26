import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { type NotificationFixture, startNotificationFixture } from './notification.fixture.ts';
import { createTestProject } from './project.fixture.ts';
import { deviceToken, FakePushSender } from './push-fake-sender.ts';
import { taskTurns } from './task-turn.fixture.ts';

const sender = new FakePushSender();
const adaToken = deviceToken('a1');
const boToken = deviceToken('b2');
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

test('a turn that fails for good pushes the person steering the Task, not the one who started it', async () => {
    const { owner, peer, serverId } = fixture;
    const { id: projectId } = await createTestProject(owner, { name: 'ops-failures', serverId });
    const [computer] = (await fixture.harness.sql`select id from computers`) as { id: string }[];
    const { task } = await owner.trpc.task.start.mutate({
        computerId: computer?.id,
        model: 'gpt-5.6-sol',
        projectId,
        prompt: 'Rotate the signing key',
        requestId: 'req-failure-push',
        serverId,
    });
    const turns = taskTurns(fixture.database.db, {
        agentId: task.agentId ?? '',
        computerId: computer?.id ?? '',
        serverId,
    });
    const started = await turns.start();
    await turns.fail(started, { outputProduced: true });
    const first = await sender.sentFor(started, 1);
    expect(first.map((push) => push.device.token)).toEqual([adaToken]);

    const { message } = await peer.trpc.chat.send.mutate({
        chatId: task.chatId ?? '',
        content: 'Use the new vault.',
        nonce: createOpaqueId('non'),
        serverId,
    });
    const steered = await turns.start();
    await turns.fail(steered, { outputProduced: true });
    const pushes = await sender.sentFor(steered, 1);
    expect(pushes.map((push) => push.device.token)).toEqual([boToken]);
    expect(pushes[0]?.payload).toMatchObject({
        aps: { alert: { body: 'Run failed' } },
        chatId: task.chatId,
        messageId: message.id,
        serverId,
    });
});
