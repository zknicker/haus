import { expect, test } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import {
    computerId,
    mintRunner,
    agentSend,
    agentGet,
    suiteState,
} from './haus-agent-run.fixture.ts';
import { homeAgentsInChannel } from './project-home.fixture.ts';
import { createTestProject } from './project.fixture.ts';

export function registerAgentMessageReferencesPersistCases() {
    test('Agent message references persist as stable Agent and Chat links', async () => {
        const blippy = await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Blippy',
            handle: 'blippy',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const tiny = await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Tiny',
            handle: 'tiny',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const channel = await createTestProject(suiteState.owner, {
            agentIds: [suiteState.agentId, blippy.agent.id, tiny.agent.id],
            name: 'canonical-product',
            serverId: suiteState.serverId,
        });
        const unjoinedChannelId = 'cht_unjoinedreference';
        await suiteState.harness.sql`
        insert into chats (id, server_id, kind, name)
        values (${unjoinedChannelId}, ${suiteState.serverId}, 'channel', 'unjoined-product')
    `;
        await suiteState.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${suiteState.serverId}, ${unjoinedChannelId}, ${suiteState.ownerUserId})
    `;
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_reference_canonical',
        });
        const inputContent =
            'Coordinate @blippy, @tiny, @ada, and unknown @future in #unjoined-product and #canonical-product.';
        const sent = await agentSend(minted.runnerToken, {
            content: inputContent,
            nonce: 'agent_reference_canonicalization_1',
            target: '#canonical-product',
        });
        const expectedContent = `Coordinate [@blippy](agent://${blippy.agent.id}), [@tiny](agent://${tiny.agent.id}), [@ada](user://${suiteState.ownerUserId}), and unknown @future in [#unjoined-product](chat://${unjoinedChannelId}) and [#canonical-product](chat://${channel.id}).`;

        expect(sent).toMatchObject({
            body: { message: { chat_id: channel.id, content: expectedContent }, state: 'sent' },
            status: 200,
        });
        const rows = (await suiteState.harness.sql`
        select content from chat_messages
        where server_id = ${suiteState.serverId} and nonce = 'agent_reference_canonicalization_1'
    `) as { content: string }[];
        expect(rows).toEqual([{ content: expectedContent }]);

        const pending = (await suiteState.harness.sql`
        select agent_id, content from agent_inbox
        where server_id = ${suiteState.serverId} and dedupe_key = ${sent.body.message?.id ?? ''}
        order by agent_id
    `) as { agent_id: string; content: string }[];
        expect(pending).toEqual(
            expect.arrayContaining([
                { agent_id: blippy.agent.id, content: expectedContent },
                { agent_id: tiny.agent.id, content: expectedContent },
            ])
        );
        expect(pending).toHaveLength(2);

        await suiteState.owner.trpc.agent.delete.mutate({
            agentId: blippy.agent.id,
            confirmation: 'Blippy',
            serverId: suiteState.serverId,
        });
        await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Blippy Replacement',
            handle: 'blippy',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Future',
            handle: 'future',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const replay = await agentSend(minted.runnerToken, {
            content: inputContent,
            nonce: 'agent_reference_canonicalization_1',
            target: '#canonical-product',
        });
        expect(replay).toMatchObject({
            body: { message: { content: expectedContent, id: sent.body.message?.id } },
            status: 200,
        });
    });

    test('Agent reference expansion cannot exceed the durable message limit', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_reference_length',
        });
        const content = `${'x'.repeat(31_990)} @sage`;
        expect(content.length).toBeLessThanOrEqual(32_000);

        const sent = await agentSend(minted.runnerToken, {
            content,
            nonce: 'agent_reference_length_1',
            target: 'captain:@sage',
        });

        expect(sent).toMatchObject({ body: { code: 'INVALID_ARG' }, status: 400 });
        const rows = (await suiteState.harness.sql`
        select id from chat_messages
        where server_id = ${suiteState.serverId}
          and chat_id = ${suiteState.captainChatId}
          and nonce = 'agent_reference_length_1'
    `) as { id: string }[];
        expect(rows).toEqual([]);
    });

    test('an Agent send resolves its target instead of writing into the launch chat', async () => {
        const channelId = 'cht_targetchannel01';
        await suiteState.harness.sql`
        insert into chats (id, server_id, kind, name)
        values (${channelId}, ${suiteState.serverId}, 'channel', 'dispatch')
    `;
        await suiteState.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${suiteState.serverId}, ${channelId}, ${suiteState.ownerUserId})
    `;
        await homeAgentsInChannel(suiteState.harness.sql, suiteState.serverId, channelId, [
            suiteState.agentId,
        ]);
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_target_1',
        });

        const sent = await agentSend(minted.runnerToken, {
            content: 'This belongs in dispatch.',
            nonce: 'agent_target_nonce_1',
            target: '#dispatch',
        });
        expect(sent.status).toBe(200);
        expect(sent.body.message).toMatchObject({ chat_id: channelId });

        const rows = (await suiteState.harness.sql`
        select chat_id from chat_messages
        where server_id = ${suiteState.serverId} and nonce = 'agent_target_nonce_1'
    `) as { chat_id: string }[];
        expect(rows).toEqual([{ chat_id: channelId }]);

        const denied = await agentSend(minted.runnerToken, {
            content: 'This must not land.',
            nonce: 'agent_target_nonce_denied',
            target: '#missing',
        });
        expect(denied.status).toBe(404);
        expect(denied.body.code).toBe('INVALID_TARGET');
    });

    test('As Claim enters the Agent inbox with canonical unassigned claim metadata', async () => {
        const created = await suiteState.owner.trpc.claim.create.mutate({
            chatId: suiteState.captainChatId,
            content: 'Prepare the weekly launch brief.',
            nonce: 'claim_delivery_fixture',
            serverId: suiteState.serverId,
        });

        expect(created.claim).toMatchObject({
            assigneeAgentId: null,
            origin: 'composed',
            status: 'todo',
        });
        const pending = (await suiteState.harness.sql`
        select dedupe_key from agent_inbox
        where server_id = ${suiteState.serverId}
          and agent_id = ${suiteState.agentId}
          and dedupe_key = ${created.claim.messageId}
    `) as Array<{ dedupe_key: string }>;
        expect(pending).toEqual([{ dedupe_key: created.claim.messageId }]);

        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_claim_projection',
        });
        const history = await agentGet(minted.runnerToken, '/api/agent/history', {
            target: 'captain:@sage',
        });
        expect(
            history.body.messages?.find((message) => message.id === created.claim.messageId)?.claim
        ).toMatchObject({ number: created.claim.number, status: 'todo' });
    });
}
