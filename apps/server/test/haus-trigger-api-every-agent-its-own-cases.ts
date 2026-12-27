import { expect, test } from 'bun:test';
import { createTestChannel } from './channel.fixture.ts';
import { fire, agentRequest, suiteState } from './haus-trigger-api.fixture.ts';

export function registerEveryAgentItsOwnCases() {
    test('keeps every Agent to its own triggers', async () => {
        const created = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: suiteState.sageAnchorId,
            title: 'Sage only',
        });
        const triggerId = created.body.trigger?.id ?? '';

        const peerList = await agentRequest(suiteState.peerToken, 'GET', '/api/agent/triggers');
        expect(peerList.body.triggers).toEqual([]);
        for (const [method, path] of [
            ['GET', `/api/agent/triggers/${triggerId}`],
            ['GET', `/api/agent/triggers/${triggerId}/log`],
            ['POST', `/api/agent/triggers/${triggerId}/disable`],
            ['POST', `/api/agent/triggers/${triggerId}/rotate`],
            ['DELETE', `/api/agent/triggers/${triggerId}`],
        ] as const) {
            const refused = await agentRequest(suiteState.peerToken, method, path);
            expect(refused).toMatchObject({ body: { code: 'INVALID_TARGET' }, status: 404 });
        }
        await expect(
            agentRequest(suiteState.sageToken, 'GET', `/api/agent/triggers/${triggerId}`)
        ).resolves.toMatchObject({ status: 200 });
    });

    test('refuses an anchor the Agent cannot reach or post in', async () => {
        const room = {
            agentIds: [suiteState.doomedAgentId],
            name: 'private-room',
            serverId: suiteState.serverId,
        };
        const privateChannel = await createTestChannel(suiteState.owner, room);
        const otherCaptainChat = await suiteState.owner.trpc.chat.send.mutate({
            agentId: suiteState.doomedAgentId,
            content: 'Not for Sage',
            nonce: 'trigger_api_other_captain_chat',
            serverId: suiteState.serverId,
            targetKind: 'captain',
        });
        const refused = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: otherCaptainChat.message.id,
            title: 'Reaching too far',
        });
        expect(refused).toMatchObject({ body: { code: 'INVALID_TARGET' }, status: 404 });

        const unreachable = await suiteState.owner.trpc.chat.send.mutate({
            chatId: privateChannel.id,
            content: 'Members only',
            nonce: 'trigger_api_private',
            serverId: suiteState.serverId,
        });

        const outside = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: unreachable.message.id,
            title: 'Not a member',
        });
        expect(outside).toMatchObject({ body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 });
    });

    test('anchors a trigger in an archived channel and leaves it archived', async () => {
        const channel = await createTestChannel(suiteState.owner, {
            agentIds: [suiteState.sageAgentId],
            name: 'archived-anchor',
            serverId: suiteState.serverId,
        });
        const chat = { chatId: channel.id, serverId: suiteState.serverId };
        const anchor = await suiteState.owner.trpc.chat.send.mutate({
            ...chat,
            content: 'Archived soon',
            nonce: 'trigger_api_archived',
        });
        await suiteState.owner.trpc.chat.archiveChannel.mutate(chat);

        const created = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: anchor.message.id,
            title: 'Archived anchor',
        });
        expect(created.status).toBe(200);
        await expect(fire(created.body.trigger?.id ?? '', created.body.secret)).resolves.toBe(202);
        await expect(suiteState.owner.trpc.chat.get.query(chat)).resolves.toMatchObject({
            archivedAt: expect.any(String),
        });
    });

    test('rotating replaces the secret and retires the old one', async () => {
        const created = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: suiteState.sageAnchorId,
            title: 'Rotatable',
        });
        const triggerId = created.body.trigger?.id ?? '';

        const rotated = await agentRequest(
            suiteState.sageToken,
            'POST',
            `/api/agent/triggers/${triggerId}/rotate`
        );

        expect(rotated.body.secret).toMatch(/^grtt_/u);
        expect(rotated.body.secret).not.toBe(created.body.secret);
        await expect(fire(triggerId, created.body.secret)).resolves.toBe(401);
        await expect(fire(triggerId, rotated.body.secret)).resolves.toBe(202);
    });

    test('reads its own fire log and the stored payload of one fire', async () => {
        const created = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: suiteState.sageAnchorId,
            title: 'Logged',
        });
        const triggerId = created.body.trigger?.id ?? '';
        await fire(triggerId, created.body.secret, '{"build":"green"}');

        const log = await agentRequest(
            suiteState.sageToken,
            'GET',
            `/api/agent/triggers/${triggerId}/log`
        );
        const fireId = log.body.fires?.[0]?.id ?? '';
        const detail = await agentRequest(
            suiteState.sageToken,
            'GET',
            `/api/agent/triggers/${triggerId}/log?fire=${fireId}`
        );

        expect(log.body.kind).toBe('fires');
        expect(log.body).not.toHaveProperty('fire');
        expect(log.body.fires).toHaveLength(1);
        expect(log.body.fires?.[0]).toMatchObject({ payloadBytes: 17, triggerId });
        expect(log.body.fires?.[0]).not.toHaveProperty('payload');
        expect(detail.body.kind).toBe('fire');
        expect(detail.body).not.toHaveProperty('fires');
        expect(detail.body.fire).toMatchObject({ id: fireId, payload: '{"build":"green"}' });
    });

    test('pages the fire log with limit and refuses a limit outside 1 to 100', async () => {
        const created = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: suiteState.sageAnchorId,
            title: 'Paged',
        });
        const triggerId = created.body.trigger?.id ?? '';
        for (const key of ['a', 'b', 'c']) {
            await fire(triggerId, created.body.secret, `{"key":"${key}"}`);
        }

        const paged = await agentRequest(
            suiteState.sageToken,
            'GET',
            `/api/agent/triggers/${triggerId}/log?limit=2`
        );
        const refused = await agentRequest(
            suiteState.sageToken,
            'GET',
            `/api/agent/triggers/${triggerId}/log?limit=101`
        );

        expect(paged.body.fires).toHaveLength(2);
        expect(refused.status).toBe(400);
    });

    test('disables a trigger whose owner is no longer an active Agent', async () => {
        const created = await agentRequest(suiteState.doomedToken, 'POST', '/api/agent/triggers', {
            messageId: suiteState.sageAnchorId,
            title: 'Owner leaves',
        });
        const triggerId = created.body.trigger?.id ?? '';
        await suiteState.harness
            .sql`update agents set retired_at = now() where id = ${suiteState.doomedAgentId}`;

        const response = await fetch(
            new URL(`/api/triggers/${triggerId}`, suiteState.harness.url),
            {
                body: '{}',
                headers: { authorization: `Bearer ${created.body.secret}` },
                method: 'POST',
            }
        );

        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({ code: 'trigger_unavailable' });
        const [row] = (await suiteState.harness.sql`
        select status from triggers where id = ${triggerId}
    `) as { status: string }[];
        expect(row.status).toBe('disabled');
    });

    test('shows an Agent-created trigger and arms or disables it from the App', async () => {
        const created = await agentRequest(suiteState.sageToken, 'POST', '/api/agent/triggers', {
            messageId: suiteState.sageAnchorId,
            title: 'Operator visible',
        });
        const triggerId = created.body.trigger?.id ?? '';
        await fire(triggerId, created.body.secret, 'ping');

        await expect(
            suiteState.owner.trpc.trigger.list.query({
                agentId: suiteState.sageAgentId,
                serverId: suiteState.serverId,
                status: 'armed',
            })
        ).resolves.toContainEqual(
            expect.objectContaining({
                createdByHandle: null,
                createdByUserId: null,
                id: triggerId,
                kind: 'webhook',
                ownerHandle: 'sage',
                status: 'armed',
                url: new URL(`/api/triggers/${triggerId}`, suiteState.harness.url).toString(),
            })
        );
        await expect(
            suiteState.admin.trpc.trigger.runs.query({ serverId: suiteState.serverId, triggerId })
        ).resolves.toEqual([expect.objectContaining({ payloadBytes: 4, triggerId })]);

        const disabled = await suiteState.admin.trpc.trigger.setStatus.mutate({
            serverId: suiteState.serverId,
            status: 'disabled',
            triggerId,
        });
        expect(disabled.trigger).toMatchObject({ id: triggerId, status: 'disabled' });
        expect(disabled.trigger).not.toHaveProperty('secret');
        await expect(fire(triggerId, created.body.secret)).resolves.toBe(409);

        const again = await suiteState.admin.trpc.trigger.setStatus.mutate({
            serverId: suiteState.serverId,
            status: 'disabled',
            triggerId,
        });
        expect(again.trigger).toMatchObject({
            status: 'disabled',
            version: disabled.trigger.version,
        });
        const armed = await suiteState.admin.trpc.trigger.setStatus.mutate({
            serverId: suiteState.serverId,
            status: 'armed',
            triggerId,
        });
        expect(armed.trigger).toMatchObject({ disabledAt: null, status: 'armed' });
        await expect(fire(triggerId, created.body.secret)).resolves.toBe(202);
    });
}
