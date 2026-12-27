import { expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createInlineReplyHelpers } from './haus-inline-replies-helpers.ts';

const fixture = agentCreationFixture();
const { follows, recipients, sendInlineAgent } = createInlineReplyHelpers(fixture);

test('inline replies reach the member Captains, and no one outside the channel joins the chain', async () => {
    const orbit = await fixture.mintRunner('run_inline_orbit');
    const peer = await fixture.mintRunner(
        'run_inline_peer',
        fixture.peerAgentId,
        fixture.channelId
    );
    const members = [{ agentId: fixture.orbitAgentId, mentioned: false }];

    const root = await fixture.owner.trpc.chat.send.mutate({
        chatId: fixture.channelId,
        content: 'A human root starts this inline conversation.',
        nonce: 'inline_root_human',
        serverId: fixture.serverId,
    });
    expect(await recipients(root.message.id)).toEqual(members);

    const first = await sendInlineAgent(orbit.token, {
        content: 'Orbit replies first.',
        nonce: 'inline_reply_first',
        replyToMessageId: root.message.id,
        target: '#product',
    });
    expect(first.status).toBe(200);
    expect(first.body.message?.reply).toMatchObject({
        parent: { id: root.message.id },
        parentMessageId: root.message.id,
        root: { id: root.message.id },
        rootMessageId: root.message.id,
    });
    expect(await recipients(first.body.message?.id)).toEqual([]);
    expect(await follows(root.message.id)).toEqual([
        { agentId: fixture.orbitAgentId, followed: true },
    ]);

    const followed = await fixture.post('/api/agent/messages/follow', peer, {
        messageId: root.message.id.slice(4, 12),
        target: '#product',
    });
    expect(followed).toMatchObject({ body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 });

    const mention = await sendInlineAgent(orbit.token, {
        content: '@peer please inspect this direct mention.',
        nonce: 'inline_reply_mention',
        replyToMessageId: first.body.message?.id ?? '',
        target: '#product',
    });
    expect(mention).toMatchObject({ body: { code: 'MENTION_OUTSIDE_CHANNEL' }, status: 403 });
    expect(await follows(root.message.id)).toEqual([
        { agentId: fixture.orbitAgentId, followed: true },
    ]);

    const orphanRoot = await fixture.owner.trpc.chat.send.mutate({
        chatId: fixture.channelId,
        content: 'A separate human root has no Agent participation.',
        nonce: 'inline_orphan_root',
        serverId: fixture.serverId,
    });
    const orphanReply = await fixture.owner.trpc.chat.send.mutate({
        chatId: fixture.channelId,
        content: 'Every member Captain receives this never-subscribed reply.',
        nonce: 'inline_orphan_reply',
        replyToMessageId: orphanRoot.message.id,
        serverId: fixture.serverId,
    });
    expect(await recipients(orphanReply.message.id)).toEqual(members);
});
