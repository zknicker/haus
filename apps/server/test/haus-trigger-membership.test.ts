import { expect, test } from 'bun:test';
import { createTestChannel, joinTestChannel } from './channel.fixture.ts';
import {
    agentRequest,
    createTrigger,
    fire,
    registerSuiteLifecycle,
    sendAnchor,
    suiteState,
} from './haus-triggers.fixture.ts';
import { whileServerRowIsHeld } from './server-row-lock.ts';

registerSuiteLifecycle();

test('a disabled Trigger stays disabled until its Captain is back in the channel', async () => {
    const { chatId, messageId } = await openAnchor('deploys');
    const created = await createTrigger('Deploy finished', { messageId });
    const triggerId = created.body.trigger?.id ?? '';
    await agentRequest('POST', `/api/agent/triggers/${triggerId}/disable`);
    expect(
        await agentRequest('POST', '/api/agent/channels/leave', { target: '#deploys' })
    ).toMatchObject({ status: 200 });
    const setArmed = () =>
        suiteState.owner.trpc.trigger.setStatus.mutate({
            serverId: suiteState.serverId,
            status: 'armed',
            triggerId,
        });

    expect(await agentRequest('POST', `/api/agent/triggers/${triggerId}/enable`)).toMatchObject({
        body: {
            code: 'POST_OUTSIDE_CHANNEL',
            message:
                '@sage isn’t in #deploys, so this Trigger can’t wake it there. Add @sage to the channel first.',
            nextAction: 'haus channel add "#deploys" @sage, then enable the Trigger again.',
        },
        status: 403,
    });
    await expect(setArmed()).rejects.toMatchObject({
        data: { code: 'FORBIDDEN' },
        message:
            '@sage isn’t in #deploys, so this Trigger can’t wake it there. Add @sage to the channel first.',
    });
    expect(await statusOf(triggerId)).toBe('disabled');

    await joinSage(chatId);
    expect(await setArmed()).toMatchObject({ trigger: { status: 'armed' } });
});

test('a Captain that leaves while its Trigger waits its turn does not create it', async () => {
    const { chatId, messageId } = await openAnchor('builds');
    const { harness, serverId } = suiteState;
    const started = Promise.withResolvers<Awaited<ReturnType<typeof createTrigger>>>();
    await whileServerRowIsHeld(harness.sql, serverId, async (queued) => {
        void createTrigger('Build finished', { messageId }).then(started.resolve, started.reject);
        await queued(1);
        await dropSage(chatId);
    });

    expect(await started.promise).toMatchObject({
        body: { code: 'POST_OUTSIDE_CHANNEL' },
        status: 403,
    });
    expect(await harness.sql`select id from triggers where anchor_chat_id = ${chatId}`).toEqual([]);
});

test('a fire for a Captain outside the channel is refused and disables the Trigger', async () => {
    const { chatId, messageId } = await openAnchor('alerts');
    const created = await createTrigger('Alert raised', { messageId });
    const triggerId = created.body.trigger?.id ?? '';
    await dropSage(chatId);

    const refused = await fire(triggerId, { secret: created.body.secret });

    expect(refused).toMatchObject({ body: { code: 'trigger_unavailable' }, status: 409 });
    expect(await statusOf(triggerId)).toBe('disabled');
    expect(
        await suiteState.harness.sql`
            select id from agent_inbox where chat_id = ${chatId} and source = 'trigger'
        `
    ).toEqual([]);
});

async function openAnchor(name: string) {
    const { agentId, owner, serverId } = suiteState;
    const { id: chatId } = await createTestChannel(owner, { agentIds: [agentId], name, serverId });
    return { chatId, messageId: await sendAnchor(chatId, `Watch ${name}`, `anchor_${name}`) };
}

async function joinSage(chatId: string) {
    const { agentId, harness, serverId } = suiteState;
    await joinTestChannel(harness.sql, { agentIds: [agentId], chatId, serverId });
}

async function dropSage(chatId: string) {
    await suiteState.harness.sql`
        delete from channel_members
        where chat_id = ${chatId} and agent_id = ${suiteState.agentId}
    `;
}

async function statusOf(triggerId: string) {
    const [row] = await suiteState.harness.sql`
        select status from triggers where id = ${triggerId}
    `;
    return row.status;
}
