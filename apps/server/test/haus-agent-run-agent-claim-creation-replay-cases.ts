import { expect, test } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import { joinTestChannel } from './channel.fixture.ts';
import {
    computerId,
    mintRunner,
    agentSend,
    agentGet,
    agentPost,
    suiteState,
} from './haus-agent-run.fixture.ts';

export function registerAgentClaimCreationReplayCases() {
    test('Agent claim creation is replay-safe and directly wakes an assigned peer', async () => {
        const channelId = 'cht_claimdelegation01';
        await suiteState.harness.sql`
        insert into chats (id, server_id, kind, name)
        values (${channelId}, ${suiteState.serverId}, 'channel', 'claim-delegation')
    `;
        await suiteState.harness.sql`
        insert into channel_members (server_id, chat_id, user_id)
        values (${suiteState.serverId}, ${channelId}, ${suiteState.ownerUserId})
    `;
        const peer = await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Scout',
            handle: 'scout',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        await joinTestChannel(suiteState.harness.sql, {
            agentIds: [suiteState.agentId, peer.agent.id],
            chatId: channelId,
            serverId: suiteState.serverId,
        });
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_claim_peer_assignment',
        });
        const body = {
            assignee: '@scout',
            nonce: 'agent_claim_peer_assignment',
            target: '#claim-delegation',
            titles: ['Scout the release notes.'],
        };
        const created = await agentPost(minted.runnerToken, '/api/agent/claims/create', body);
        expect(created).toMatchObject({
            body: {
                claims: [
                    {
                        assignee: {
                            handle: 'scout',
                            id: peer.agent.id,
                        },
                        status: 'todo',
                    },
                ],
            },
            status: 200,
        });
        const messageId = String(created.body.claims[0]?.message.id);
        const appMessages = await suiteState.owner.trpc.chat.messages.query({
            chatId: channelId,
            serverId: suiteState.serverId,
        });
        expect(appMessages.messages).toHaveLength(1);
        expect(appMessages.messages[0]?.id).toBe(messageId);
        await expect(
            suiteState.owner.trpc.chat.search.query({
                chatId: channelId,
                query: 'Assigned scout',
                serverId: suiteState.serverId,
            })
        ).resolves.toEqual([]);
        const channel = (
            await suiteState.owner.trpc.chat.list.query({ serverId: suiteState.serverId })
        ).find((candidate) => candidate.id === channelId);
        expect(channel?.unreadCount).toBe(1);
        const replayed = await agentPost(minted.runnerToken, '/api/agent/claims/create', body);
        expect(replayed.body.claims[0]?.message.id).toBe(messageId);
        const conflictingReplay = await agentPost(minted.runnerToken, '/api/agent/claims/create', {
            ...body,
            assignee: undefined,
        });
        expect(conflictingReplay).toMatchObject({
            body: { code: 'IDEMPOTENCY_KEY_REUSED' },
            status: 409,
        });
        const rows = (await suiteState.harness.sql`
        select count(*)::int as count
        from chat_messages
        where server_id = ${suiteState.serverId}
          and chat_id = ${channelId}
          and nonce = 'agent_claim_peer_assignment:0'
    `) as Array<{ count: number }>;
        expect(rows).toEqual([{ count: 1 }]);
        const pending = (await suiteState.harness.sql`
        select agent_id, dedupe_key, mentioned, source
        from agent_inbox
        where server_id = ${suiteState.serverId}
          and chat_id = ${channelId} and (agent_id = ${peer.agent.id} or source = 'claim_assignment')
        order by created_at, id
    `) as Array<{ agent_id: string; dedupe_key: string; mentioned: boolean; source: string }>;
        const authorless = (await suiteState.harness.sql`
        select id from chat_messages
        where server_id = ${suiteState.serverId} and chat_id = ${channelId}
          and author_user_id is null and author_agent_id is null
    `) as Array<{ id: string }>;
        expect(authorless).toEqual([]);
        expect(pending).toEqual(
            expect.arrayContaining([
                {
                    agent_id: peer.agent.id,
                    dedupe_key: messageId,
                    mentioned: false,
                    source: 'agent:sage',
                },
                {
                    agent_id: peer.agent.id,
                    dedupe_key: `claim-assign:${messageId}:1`,
                    mentioned: true,
                    source: 'claim_assignment',
                },
            ])
        );
        expect(pending).toHaveLength(2);
        const peerRunner = await mintRunner({
            agentId: peer.agent.id,
            chatId: channelId,
            runId: 'run_claim_peer_assignment_events',
        });
        await suiteState.harness.sql`
        update agent_delivery
        set active_run_id = 'run_claim_peer_assignment_events',
            active_run_chat_id = ${channelId},
            active_run_computer_id = ${computerId},
            active_run_runtime_id = 'codex',
            active_run_model_id = 'gpt-5.6-sol',
            active_run_reasoning_effort = 'medium',
            accepted_at = now(),
            dispatched_at = now()
        where agent_id = ${peer.agent.id}
    `;
        const eventsResponse = await fetch(new URL('/api/agent/events', suiteState.harness.url), {
            headers: { authorization: `Bearer ${peerRunner.runnerToken}` },
        });
        expect(eventsResponse.status).toBe(200);
        const events = (await eventsResponse.json()) as {
            automations: Array<{
                content: string;
                id: string;
                senderHandle: string;
                senderType: string;
                target: string;
            }>;
            messages: Array<{
                message: {
                    author: { kind: string };
                    content: string;
                    id: string;
                    role: string;
                    sender: { handle: string | null; type: string };
                };
                target: string;
            }>;
            more: boolean;
        };
        expect(events.more).toBe(false);
        expect(
            events.messages.map(({ message }) => ({
                authorKind: message.author.kind,
                content: message.content,
                id: message.id,
                role: message.role,
                senderHandle: message.sender.handle,
                senderType: message.sender.type,
            }))
        ).toEqual([
            {
                authorKind: 'agent',
                content: 'Scout the release notes.',
                id: messageId,
                role: 'assistant',
                senderHandle: 'sage',
                senderType: 'agent',
            },
        ]);
        expect(events.automations).toEqual([
            {
                content:
                    '[Haus claim assignment claim=#1 target=#claim-delegation assignedBy=@sage] Scout the release notes.',
                createdAt: expect.any(String),
                id: `claim-assign:${messageId}:1`,
                senderHandle: 'haus',
                senderType: 'system',
                target: '#claim-delegation',
            },
        ]);
        const follows = (await suiteState.harness.sql`
        select followed
        from agent_message_follows
        where server_id = ${suiteState.serverId}
          and agent_id = ${peer.agent.id}
          and root_message_id = ${messageId}
    `) as Array<{ followed: boolean }>;
        expect(follows).toEqual([{ followed: true }]);
        const reply = await suiteState.owner.trpc.chat.send.mutate({
            chatId: channelId,
            content: 'First reply on the assigned claim.',
            nonce: 'agent_claim_peer_assignment_reply',
            replyToMessageId: messageId,
            serverId: suiteState.serverId,
        });
        expect(
            await suiteState.harness.sql`
            select agent_id from agent_inbox
            where agent_id = ${peer.agent.id} and dedupe_key = ${reply.message.id}
        `
        ).toEqual([{ agent_id: peer.agent.id }]);
        await suiteState.owner.trpc.agent.delete.mutate({
            agentId: peer.agent.id,
            confirmation: peer.agent.displayName,
            serverId: suiteState.serverId,
        });
    });

    test('an Agent owns its profile description and that description rides its messages', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_profile_1',
        });
        const updated = await agentPost(minted.runnerToken, '/api/agent/profile/update', {
            description: 'Resident systems investigator',
        });
        expect(updated).toMatchObject({
            body: {
                profile: {
                    description: 'Resident systems investigator',
                    handle: 'sage',
                    isSelf: true,
                },
            },
            status: 200,
        });

        const profile = await agentGet(minted.runnerToken, '/api/agent/profile', {});
        expect(profile.body.profile).toMatchObject({
            description: 'Resident systems investigator',
            handle: 'sage',
            isSelf: true,
        });

        const sent = await agentSend(minted.runnerToken, {
            content: 'Profile descriptions should travel.',
            nonce: 'agent_profile_nonce_1',
            target: 'captain:@sage',
        });
        expect(sent.body.message?.sender).toEqual({
            description: 'Resident systems investigator',
            handle: 'sage',
            type: 'agent',
        });
    });
}
