import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { resolveAgentMessageCause } from '../automations/infer-message-cause.ts';
import { createChannel } from '../channels/create-channel.ts';
import { stripProviderReferenceMarkers } from '../chats/provider-reference-markers.ts';
import { readExistingAgentMessage } from '../chats/send-agent-message-replay.ts';
import { sendAgentMessage } from '../chats/send-agent-message.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { resolveChannelMembers } from './channel-member-refs.ts';
import { readAgentChannel } from './channel-view.ts';

export async function createAgentChannel(
    db: HausDatabase,
    agentDelivery: AgentDelivery,
    runner: ResolvedRunner,
    input: {
        content: string;
        from?: string;
        members: readonly string[];
        name: string;
        nonce: string;
    }
) {
    const { agentId, runId, serverId } = runner;
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, serverId);
        const created = await createChannel(tx, {
            ...(await resolveChannelMembers(tx, serverId, input.members)),
            actor: { agentId, kind: 'agent' },
            name: input.name,
            serverId,
        });
        const chatId = created.chat.id;
        const channel = await readAgentChannel(tx, runner, chatId);
        const first = {
            agentId,
            attachmentIds: [],
            chatId,
            completesReply: false,
            content: stripProviderReferenceMarkers(input.content).trimEnd(),
            nonce: input.nonce,
            runId,
            serverId,
            target: `#${created.chat.name}`,
        };
        const retried =
            !created.created &&
            (await readExistingAgentMessage(tx, first))?.authorAgentId === agentId;
        if (!(created.created || retried)) {
            return { channel, state: 'exists' as const };
        }
        const cause = retried
            ? null
            : await resolveAgentMessageCause(tx, { ...runner, chatId, from: input.from });
        const result = await sendAgentMessage(
            tx,
            { ...first, ...(cause ? { cause } : {}) },
            agentDelivery
        );
        return { channel, chatId, events: created.events, result, state: 'sent' as const };
    });
}
