import { expect, test } from 'bun:test';
import { joinTestChannel } from './channel.fixture.ts';
import {
    mintRunner,
    agentSend,
    agentGet,
    agentPost,
    suiteState,
} from './haus-agent-run.fixture.ts';

export function registerChannelSendHoldsDurableCases() {
    test('a channel send holds a durable draft until the Agent catches up', async () => {
        const channelId = 'cht_targetchannel01';
        await joinTestChannel(suiteState.harness.sql, {
            agentIds: [suiteState.agentId],
            chatId: channelId,
            serverId: suiteState.serverId,
        });
        const minted = await mintRunner({ chatId: suiteState.captainChatId, runId: 'run_hold_1' });
        await suiteState.owner.trpc.chat.send.mutate({
            chatId: channelId,
            content: '@sage new peer context before the reply.',
            nonce: 'human_hold_1',
            serverId: suiteState.serverId,
        });

        const held = await agentSend(minted.runnerToken, {
            content: '  This exact reply\n\n    keeps internal formatting.  \n\nHeld ending \t\n',
            nonce: 'agent_hold_nonce_1',
            target: '#dispatch',
        });
        expect(held.status).toBe(200);
        expect(held.body).toMatchObject({
            continueAnywaySuggested: false,
            newMessageCount: 1,
            reholdCount: 1,
            state: 'held',
        });
        expect(held.body.shownMessages?.[0]).toMatchObject({
            content: '@sage new peer context before the reply.',
        });
        const drafts = (await suiteState.harness.sql`
        select content from agent_message_drafts
        where server_id = ${suiteState.serverId} and agent_id = ${suiteState.agentId} and chat_id = ${channelId}
    `) as { content: string }[];
        expect(drafts).toEqual([
            { content: '  This exact reply\n\n    keeps internal formatting.  \n\nHeld ending' },
        ]);
        for (const reholdCount of [2, 3, 4]) {
            await suiteState.owner.trpc.chat.send.mutate({
                chatId: channelId,
                content: `@sage update ${reholdCount} before release.`,
                nonce: `human_hold_${reholdCount}`,
                serverId: suiteState.serverId,
            });
            const reheld = await agentSend(minted.runnerToken, {
                nonce: `agent_hold_nonce_${reholdCount}`,
                sendDraft: true,
                target: '#dispatch',
            });
            expect(reheld.body).toMatchObject({
                continueAnywaySuggested: reholdCount === 4,
                reholdCount,
                state: 'held',
            });
        }
        const released = await agentSend(minted.runnerToken, {
            continueAnyway: true,
            nonce: 'agent_hold_nonce_release',
            sendDraft: true,
            target: '#dispatch',
        });
        expect(released.body).toMatchObject({
            message: {
                content: '  This exact reply\n\n    keeps internal formatting.  \n\nHeld ending',
            },
            state: 'sent',
        });
    });

    test('send hold counts exact Agent handle mentions, never opaque ids or handle prefixes', async () => {
        const channelId = 'cht_targetchannel01';
        await joinTestChannel(suiteState.harness.sql, {
            agentIds: [suiteState.agentId],
            chatId: channelId,
            serverId: suiteState.serverId,
        });
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_hold_mentions_1',
        });
        for (const [index, content] of [
            `Opaque ids are not mentions: @${suiteState.agentId}`,
            'Handle prefixes are not mentions: @sage-ish',
            'Exact handles are mentions: @Sage, please inspect this.',
        ].entries()) {
            await suiteState.owner.trpc.chat.send.mutate({
                chatId: channelId,
                content,
                nonce: `human_hold_mention_${index}`,
                serverId: suiteState.serverId,
            });
        }

        const held = await agentSend(minted.runnerToken, {
            content: 'This response should pause for context.',
            nonce: 'agent_hold_mentions_1',
            target: '#dispatch',
        });
        expect(held).toMatchObject({
            body: { formalMentionCount: 1, state: 'held' },
            status: 200,
        });
    });

    test('the ported Agent CLI read surface can read, search, and resolve visible messages', async () => {
        const minted = await mintRunner({ chatId: suiteState.captainChatId, runId: 'run_read_1' });
        const sent = await agentSend(minted.runnerToken, {
            content: 'Distinctive telescope release note.',
            nonce: 'agent_read_nonce_1',
            target: 'captain:@sage',
        });
        expect(sent.status).toBe(200);
        const messageId = sent.body.message?.id;
        expect(messageId).toBeTruthy();

        const history = await agentGet(minted.runnerToken, '/api/agent/history', {
            limit: '10',
            target: 'captain:@sage',
        });
        expect(history.status).toBe(200);
        expect(history.body.messages).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    chat_id: suiteState.captainChatId,
                    content: 'Distinctive telescope release note.',
                }),
            ])
        );

        const search = await agentGet(minted.runnerToken, '/api/agent/messages/search', {
            q: 'telescope',
            sort: 'recent',
        });
        expect(search.status).toBe(200);
        expect(search.body.messages?.find((row) => row.id === messageId)?.target).toBe(
            'captain:@sage'
        );

        const resolved = await agentGet(
            minted.runnerToken,
            `/api/agent/messages/${messageId?.slice(4, 12)}`,
            {}
        );
        expect(resolved.status).toBe(200);
        expect(resolved.body.message).toMatchObject({ id: messageId });
    });

    test('an Agent uploads, sends, reads, and downloads its own attachment', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_attachment_1',
        });
        const upload = await agentPost(minted.runnerToken, '/api/agent/attachments/upload', {
            dataBase64: Buffer.from('agent attachment bytes').toString('base64'),
            filename: 'notes.txt',
        });
        expect(upload.status).toBe(200);
        expect(upload.body.attachment).toMatchObject({
            byteSize: 22,
            filename: 'notes.txt',
            mediaType: 'text/plain',
        });
        const attachmentId = String(upload.body.attachment?.id);

        const sent = await agentSend(minted.runnerToken, {
            attachmentIds: [attachmentId],
            content: 'The notes are attached.',
            nonce: 'agent_attachment_nonce_1',
            target: 'captain:@sage',
        });
        expect(sent.status).toBe(200);
        expect(sent.body.message?.attachments).toEqual([
            expect.objectContaining({ filename: 'notes.txt', id: attachmentId }),
        ]);

        const history = await agentGet(minted.runnerToken, '/api/agent/history', {
            limit: '10',
            target: 'captain:@sage',
        });
        expect(
            history.body.messages?.find((message) => message.id === sent.body.message?.id)
                ?.attachments
        ).toEqual([expect.objectContaining({ id: attachmentId })]);

        const viewed = await agentGet(
            minted.runnerToken,
            `/api/agent/attachments/${attachmentId}`,
            {}
        );
        expect(viewed.body.attachment).toMatchObject({
            dataBase64: Buffer.from('agent attachment bytes').toString('base64'),
            id: attachmentId,
        });
    });

    test('an Agent adds and removes its own canonical message reaction', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_reaction_1',
        });
        const sent = await agentSend(minted.runnerToken, {
            content: 'React to this canonical message.',
            nonce: 'agent_reaction_nonce_1',
            target: 'captain:@sage',
        });
        const messageId = String(sent.body.message?.id);

        const added = await agentPost(minted.runnerToken, '/api/agent/messages/react', {
            emoji: '👍',
            messageId: messageId.slice(4, 12),
        });
        expect(added.status).toBe(200);
        expect(added.body.message?.reactions).toEqual([
            { actors: [{ handle: 'sage', id: suiteState.agentId }], emoji: '👍' },
        ]);

        const removed = await agentPost(minted.runnerToken, '/api/agent/messages/react', {
            emoji: '👍',
            messageId,
            remove: true,
        });
        expect(removed.status).toBe(200);
        expect(removed.body.message?.reactions).toEqual([]);
    });
}
