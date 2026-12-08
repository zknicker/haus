import { createAgentAuthor } from './author.mjs';

export async function agentPostsSince(kit, chatId, agentId, head) {
    const own = (message) => message.author.kind === 'agent' && message.author.agentId === agentId;
    return (await kit.readMessages(chatId)).filter(
        (message) => own(message) && message.sequence > head
    );
}

export function agentReactions(message, agentId) {
    return (message?.reactions ?? []).filter((reaction) =>
        reaction.actors.some((actor) => actor.kind === 'agent' && actor.id === agentId)
    );
}

export async function claimMessageAsAgent(kit, { agentId, channel, messageId }) {
    const author = createAgentAuthor({
        serverId: kit.serverId,
        serverUrl: kit.harness.serverUrl,
        stamp: kit.stamp,
    });
    const token = await author.mint(agentId, channel.id);
    const response = await fetch(`${kit.harness.serverUrl}/api/agent/claims/claim`, {
        body: JSON.stringify({ messageId, target: `#${channel.name}` }),
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    const payload = await response.json().catch(() => null);
    const [result] = payload?.results ?? [];
    if (!(response.ok && result?.outcome === 'claimed')) {
        throw new Error(
            `Agent ${agentId} could not claim ${messageId} (${response.status}): ${JSON.stringify(payload)?.slice(0, 300)}`
        );
    }
    return result;
}
