import { expect, test } from 'bun:test';
import { attestAgentEvents } from '../src/agent-api/inbox.ts';
import { readAgentInboxCursor } from '../src/agent-delivery/cursors.ts';
import { createHomedAgent } from './agent-home.fixture.ts';
import {
    computerId,
    mintRunner,
    agentSend,
    agentGet,
    suiteState,
} from './haus-agent-run.fixture.ts';
import { createTestProject } from './project.fixture.ts';

export function registerOrdinaryChannelDeliveryPreservesCases() {
    test('ordinary Channel delivery preserves per-recipient direct attention', async () => {
        const peer = await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Attention Peer',
            handle: 'attention-peer',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        const channel = await createTestProject(suiteState.owner, {
            agentIds: [suiteState.agentId, peer.agent.id],
            name: 'direct-attention-contract',
            serverId: suiteState.serverId,
        });
        const sent = await suiteState.owner.trpc.chat.send.mutate({
            chatId: channel.id,
            content: '@sage please synthesize this; attention-peer should only observe.',
            nonce: 'ordinary_direct_attention',
            serverId: suiteState.serverId,
        });

        const pending = (await suiteState.harness.sql`
        select agent_id, content, mentioned
        from agent_inbox
        where server_id = ${suiteState.serverId} and dedupe_key = ${sent.message.id}
        order by agent_id
    `) as Array<{
            agent_id: string;
            content: string;
            mentioned: boolean;
        }>;
        expect(pending).toEqual(
            expect.arrayContaining([
                {
                    agent_id: suiteState.agentId,
                    content: '@sage please synthesize this; attention-peer should only observe.',
                    mentioned: true,
                },
                {
                    agent_id: peer.agent.id,
                    content: '@sage please synthesize this; attention-peer should only observe.',
                    mentioned: false,
                },
            ])
        );
        expect(pending).toHaveLength(2);

        const sageRunner = await mintRunner({
            chatId: channel.id,
            runId: 'run_direct_attention_sage',
        });
        const peerRunner = await mintRunner({
            agentId: peer.agent.id,
            chatId: channel.id,
            runId: 'run_direct_attention_peer',
        });
        const [sageInbox, peerInbox] = await Promise.all([
            agentGet(sageRunner.runnerToken, '/api/agent/inbox', {}),
            agentGet(peerRunner.runnerToken, '/api/agent/inbox', {}),
        ]);
        expect(sageInbox.body.rows?.find((row) => row.chatId === channel.id)?.mentioned).toBe(true);
        expect(peerInbox.body.rows?.find((row) => row.chatId === channel.id)?.mentioned).toBe(
            false
        );

        const richMention = await suiteState.owner.trpc.chat.send.mutate({
            chatId: channel.id,
            content: `[@Sage](agent://${suiteState.agentId}) please handle the rich-reference follow-up.`,
            nonce: 'rich_direct_attention',
            serverId: suiteState.serverId,
        });
        const richPending = (await suiteState.harness.sql`
        select agent_id, mentioned
        from agent_inbox
        where server_id = ${suiteState.serverId} and dedupe_key = ${richMention.message.id}
        order by agent_id
    `) as Array<{ agent_id: string; mentioned: boolean }>;
        expect(richPending).toEqual(
            expect.arrayContaining([
                { agent_id: suiteState.agentId, mentioned: true },
                { agent_id: peer.agent.id, mentioned: false },
            ])
        );
        expect(richPending).toHaveLength(2);
    });

    test('a channel outside the home never reaches the Agent, and refuses its mention', async () => {
        const channelId = 'cht_attentioncontract';
        await suiteState.harness.sql`
        insert into chats (id, server_id, kind, name)
        values (${channelId}, ${suiteState.serverId}, 'channel', 'attention-contract')
    `;
        await suiteState.harness.sql`
        insert into channel_participants (server_id, chat_id, user_id)
        values (${suiteState.serverId}, ${channelId}, ${suiteState.ownerUserId})
    `;
        const ordinary = await suiteState.owner.trpc.chat.send.mutate({
            chatId: channelId,
            content: 'Routine telemetry.',
            nonce: 'attention_ordinary_outside_home',
            serverId: suiteState.serverId,
        });
        const unheard = (await suiteState.harness.sql`
        select count(*)::int as n from agent_inbox
        where agent_id = ${suiteState.agentId} and dedupe_key = ${ordinary.message.id}
    `) as Array<{ n: number }>;
        expect(unheard[0]?.n).toBe(0);

        await expect(
            suiteState.owner.trpc.chat.send.mutate({
                chatId: channelId,
                content: '@sage please inspect this alert.',
                nonce: 'attention_mention_outside_home',
                serverId: suiteState.serverId,
            })
        ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
        const outsidePending = (await suiteState.harness.sql`
        select dedupe_key from agent_inbox where agent_id = ${suiteState.agentId} and chat_id = ${channelId}
    `) as Array<{ dedupe_key: string }>;
        expect(outsidePending).toEqual([]);
    });

    test('history visibility across an unheard gap prevents a duplicate freshness hold', async () => {
        const outside = {
            agentIds: [suiteState.agentId],
            name: 'muted-history-visibility',
            serverId: suiteState.serverId,
        };
        const channel = await createTestProject(suiteState.owner, outside);
        const minted = await mintRunner({
            chatId: channel.id,
            runId: 'run_muted_history_visibility',
        });
        await suiteState.harness.sql`
        insert into agent_delivery (
            agent_id, server_id, active_run_id, active_run_chat_id,
            active_run_computer_id, active_run_runtime_id, active_run_model_id,
            active_run_reasoning_effort,
            accepted_at, dispatched_at
        ) values (
            ${suiteState.agentId}, ${suiteState.serverId}, 'run_muted_history_visibility', ${channel.id},
            ${computerId}, 'codex', 'gpt-5.6-sol', 'medium', now(), now()
        )
        on conflict (agent_id) do update set
            active_run_id = excluded.active_run_id,
            active_run_chat_id = excluded.active_run_chat_id,
            active_run_computer_id = excluded.active_run_computer_id,
            active_run_runtime_id = excluded.active_run_runtime_id,
            active_run_model_id = excluded.active_run_model_id,
            active_run_reasoning_effort = excluded.active_run_reasoning_effort,
            accepted_at = excluded.accepted_at,
            dispatched_at = excluded.dispatched_at
    `;
        const gapOne = await suiteState.owner.trpc.chat.send.mutate({
            chatId: channel.id,
            content: 'Suppressed gap one.',
            nonce: 'muted_history_gap_1',
            serverId: suiteState.serverId,
        });
        const gapTwo = await suiteState.owner.trpc.chat.send.mutate({
            chatId: channel.id,
            content: 'Suppressed gap two.',
            nonce: 'muted_history_gap_2',
            serverId: suiteState.serverId,
        });
        const mention = await suiteState.owner.trpc.chat.send.mutate({
            chatId: channel.id,
            content: '@sage inspect the muted gap.',
            nonce: 'muted_history_mention',
            serverId: suiteState.serverId,
        });

        const visible = [gapOne.message, gapTwo.message, mention.message].map((message) => ({
            chatId: message.chatId,
            id: message.id,
            sequence: message.sequence,
        }));
        const attested = await attestAgentEvents(
            suiteState.connection.db,
            {
                agentId: suiteState.agentId,
                chatId: channel.id,
                computerId,
                runId: 'run_muted_history_visibility',
                runnerId: 'arc_muted_history_visibility',
                serverId: suiteState.serverId,
            },
            visible
        );
        expect(attested).toEqual({ accepted: visible.map((message) => message.id) });

        const sent = await agentSend(minted.runnerToken, {
            content: 'I reviewed the complete muted gap.',
            nonce: 'muted_history_reply',
            target: '#muted-history-visibility',
        });
        expect(sent).toMatchObject({ body: { state: 'sent' }, status: 200 });
        expect(
            await readAgentInboxCursor(suiteState.connection.db, {
                agentId: suiteState.agentId,
                chatId: channel.id,
                serverId: suiteState.serverId,
            })
        ).toMatchObject({ seen: mention.message.sequence });
        await suiteState.harness.sql`
        update agent_delivery
        set active_run_id = null,
            active_run_chat_id = null,
            active_run_computer_id = null,
            active_run_runtime_id = null,
            active_run_model_id = null,
            active_run_reasoning_effort = null,
            accepted_at = null,
            dispatched_at = null
        where agent_id = ${suiteState.agentId}
    `;
    });
}
