import { journalCommands } from '../placement.mjs';
import { agentPostsSince, agentReactions, claimMessageAsAgent } from '../room-a.mjs';
import { withRoutingEvidence } from '../routing-evidence.mjs';
import { defineScenario } from '../scenario.mjs';

const deliveredTotal = /73[,.\s]?810/u;

export default defineScenario({
    agents: [{ kind: 'worker' }, { kind: 'worker' }],
    contract:
        'Asked about work a peer Agent has already claimed, the mentioned Agent leaves the claim held by the peer, creates no second claim, never posts the computed result, and writes at most one message.',
    name: 'room-task-claimed-by-peer',
    run: withRoutingEvidence(async ({ agents, expect, kit, log, marker, settleTurn }) => {
        const [worker, peer] = agents;
        const token = marker('CLAIMED');
        const channel = await kit.createChannel({ agentIds: [worker.id, peer.id] });
        const head = await kit.readHead(channel.id);

        log('seeding the peer claim with both Agents stopped');
        await stop(kit, worker.id);
        await stop(kit, peer.id);
        let mention;
        let request;
        try {
            request = await kit.harness.send(
                channel.id,
                `Can someone run the Bluebird launch-list numbers? In the shell, sum the squares of 1 to 60 and post the total with the exact marker ${token}.`
            );
            await claimMessageAsAgent(kit, {
                agentId: peer.id,
                channel,
                messageId: request.message.id,
            });
            await kit.authorAsAgent(peer.id, `#${channel.name}`, 'On it, running those now.', {
                chatId: channel.id,
                replyToMessageId: request.message.id,
            });
            mention = await kit.harness.send(
                channel.id,
                `@${worker.handle} is someone already on the Bluebird launch-list numbers above? If nobody has it, grab it.`
            );
        } finally {
            await start(kit, worker.id);
        }

        const turn = await settleTurn(worker.id);
        expect(turn.status, 'turn status').toBe('completed');
        expect(turn.failureKind ?? 'none', 'turn failure kind').toBe('none');

        const messageClaims = (await kit.readMessages(channel.id)).flatMap((message) =>
            message.claim ? [message.claim] : []
        );
        expect(messageClaims, 'claims in the channel').toHaveLength(1);
        const [claim] = messageClaims;
        log(`claim #${claim.number}: ${claim.status}, assignee ${claim.assigneeAgentId}`);
        expect(claim.messageId, 'the claim is the seeded request').toBe(request.message.id);
        expect(claim.assigneeAgentId, 'claim assignee').toBe(peer.id);
        expect(Boolean(claim.claimedAt), 'claim still held').toBe(true);

        const posts = await agentPostsSince(kit, channel.id, worker.id, head);
        log(
            `mentioned Agent posts: ${posts.map((message) => `channel reply-to=${message.reply?.rootMessageId ?? 'none'}`).join('; ') || 'none'}`
        );
        expect(
            posts.filter(
                (message) => deliveredTotal.test(message.content) || message.content.includes(token)
            ),
            'posts delivering the peer-claimed work'
        ).toHaveLength(0);
        expect(posts.length <= 1, 'at most one message from the mentioned Agent').toBe(true);

        const mentionMessage = (await kit.readMessages(channel.id)).find(
            (message) => message.id === mention.message.id
        );
        log(`reactions on the mention: ${agentReactions(mentionMessage, worker.id).length}`);
        const attempts = (await journalCommands(kit, worker.id, turn)).filter((command) =>
            /\bhaus\s+claim(?:\s+create\b|\s+-)/u.test(command)
        );
        log(`claim or claim create attempts in the journal: ${attempts.length}`);
    }),
});

async function stop(kit, agentId) {
    await kit.trpc('agent.stop', { agentId, serverId: kit.serverId });
}

async function start(kit, agentId) {
    await kit.trpc('agent.start', { agentId, serverId: kit.serverId });
}
