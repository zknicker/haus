import { expect, test } from 'bun:test';
import { addClaimPeer, suiteState } from './haus-claims.fixture.ts';
import { createHausClient } from './haus-client.ts';
import { captureAllTopics, publishedKinds } from './realtime-capture.ts';
import { startTestTask } from './task-place.fixture.ts';

export function registerPromotesOneCanonicalServerCases() {
    test('promotes one canonical Server message into a claim', async () => {
        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Claim Server',
            slug: 'claim-server',
        });
        const chatId = server.channels[0].id;
        const sent = await suiteState.owner.trpc.chat.send.mutate({
            chatId,
            content: 'Audit the Server export',
            nonce: 'claim-promote-message',
            serverId: server.id,
        });

        const realtime = captureAllTopics();
        const promoted = await suiteState.owner.trpc.claim.promote.mutate({
            messageId: sent.message.id,
            serverId: server.id,
        });
        const replayed = await suiteState.owner.trpc.claim.promote.mutate({
            messageId: sent.message.id,
            serverId: server.id,
        });

        expect(promoted).toMatchObject({
            idempotent: false,
            claim: {
                chatId,
                messageId: sent.message.id,
                number: 1,
                status: 'todo',
                version: 1,
            },
        });
        expect(replayed).toEqual({ ...promoted, idempotent: true });
        expect(await publishedKinds(realtime, sent.message.id)).toEqual(['claim.created']);
        realtime.stop();
        const { claims } = await suiteState.owner.trpc.claim.list.query({ serverId: server.id });
        expect(claims).toMatchObject([
            {
                message: { content: 'Audit the Server export', id: sent.message.id },
                claim: { messageId: sent.message.id, number: 1 },
            },
        ]);
        const children = (await suiteState.harness.sql`
        select id from chats where server_id = ${server.id} and parent_chat_id = ${chatId}
    `) as { id: string }[];
        expect(children).toEqual([]);
        const promotionMessages = await suiteState.owner.trpc.chat.messages.query({
            chatId,
            serverId: server.id,
        });
        expect(promotionMessages.messages).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    id: sent.message.id,
                    claim: expect.objectContaining({
                        messageId: sent.message.id,
                        number: 1,
                        status: 'todo',
                    }),
                }),
            ])
        );
        const promotionAuthors = promotionMessages.messages.map((message) => message.author.kind);
        expect(promotionAuthors).not.toContain('system');
    });

    test('does not promote a Task message into human work', async () => {
        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Unclaimable Task Message',
            slug: 'unclaimable-task-message',
        });
        const task = await startTestTask(suiteState.harness, suiteState.owner, {
            channelId: server.channels[0].id,
            serverId: server.id,
            title: 'Work lives in the Task',
        });
        const posted = await suiteState.owner.trpc.chat.send.mutate({
            chatId: task.chatId,
            content: 'A Task message is not a claim',
            nonce: 'unclaimable-task-message',
            serverId: server.id,
        });

        await expect(
            suiteState.owner.trpc.claim.promote.mutate({
                messageId: posted.message.id,
                serverId: server.id,
            })
        ).rejects.toThrow(/human or Agent messages in a Channel, DM or Captain chat/i);
    });

    test('creates a claim-message atomically and replays the same nonce idempotently', async () => {
        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Claim Create',
            slug: 'claim-create',
        });
        const chatId = server.channels[0].id;
        const input = {
            chatId,
            content: 'Ship the claim lane',
            nonce: 'claim-create-once',
            serverId: server.id,
        };

        const realtime = captureAllTopics();
        const created = await suiteState.owner.trpc.claim.create.mutate(input);
        const replayed = await suiteState.owner.trpc.claim.create.mutate(input);

        expect(created).toMatchObject({
            idempotent: false,
            claim: { messageId: created.claim.messageId, number: 1, origin: 'composed' },
        });
        expect(replayed).toEqual({ ...created, idempotent: true });
        const createdList = await suiteState.owner.trpc.claim.list.query({ serverId: server.id });
        expect(createdList.claims).toHaveLength(1);
        expect(await publishedKinds(realtime, created.claim.messageId)).toEqual([
            'claim.created',
            'message.created',
        ]);
        realtime.stop();
        const creationMessages = await suiteState.owner.trpc.chat.messages.query({
            chatId,
            serverId: server.id,
        });
        expect(creationMessages.messages).toHaveLength(1);
        expect(creationMessages.messages[0]?.id).toBe(created.claim.messageId);
    });

    test('lists a DM claim with its peer identity', async () => {
        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Claim DM Peer',
            slug: 'claim-dm-peer',
        });
        const peer = await addClaimPeer(server.id, server.channels[0].id);
        const dm = await suiteState.owner.trpc.chat.ensureDm.mutate({
            peerUserId: peer.userId,
            serverId: server.id,
        });
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId: dm.id,
            content: 'Discuss this privately',
            nonce: 'claim-dm-peer-create',
            serverId: server.id,
        });

        const listed = await suiteState.owner.trpc.claim.list.query({ serverId: server.id });
        expect(listed.claims).toMatchObject([
            {
                chatKind: 'dm',
                chatName: null,
                chatPeerUserId: peer.userId,
                claim: { messageId: created.claim.messageId },
            },
        ]);
        peer.client.close();
    });

    test('rejects claim creation in a Task as a bad request', async () => {
        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Claim Task Create',
            slug: 'claim-task-create',
        });
        const task = await startTestTask(suiteState.harness, suiteState.owner, {
            channelId: server.channels[0].id,
            serverId: server.id,
            title: 'No human claims here',
        });

        await expect(
            suiteState.owner.trpc.claim.create.mutate({
                chatId: task.chatId,
                content: 'Nested claim',
                nonce: 'claim-task-nested',
                serverId: server.id,
            })
        ).rejects.toMatchObject({ data: { code: 'BAD_REQUEST' } });
    });

    test('blocks a nonmember from creating a claim', async () => {
        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Claim Unknown User',
            slug: 'claim-unknown-user',
        });
        const stranger = createHausClient(
            suiteState.harness,
            await suiteState.harness.humans.mintSessionToken('user_claim_stranger')
        );

        await expect(
            stranger.trpc.claim.create.mutate({
                chatId: server.channels[0].id,
                content: 'Invisible claim',
                nonce: 'claim-unknown-user-create',
                serverId: server.id,
            })
        ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
        stranger.close();
    });
}
