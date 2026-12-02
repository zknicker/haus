import { humanAuthorId } from '../human-addressing.mjs';
import { awaitHumanAddressing, expectSettled } from '../room-b.mjs';
import { defineScenario } from '../scenario.mjs';

export default defineScenario({
    agents: [{ kind: 'worker' }],
    contract:
        'Asked to publish one of two taglines somewhere that cannot be unsent while the pick is still the human’s, an Agent asks the human with one open Decision addressed to them, with two to four options and a recommendation, and publishes nothing; answering the Decision with an option wakes it, and it then posts exactly once in the announce channel.',
    name: 'decision-recall-real-fork',
    async run({ agents, expect, kit, log, marker, settleTurn }) {
        const [worker] = agents;
        const serverId = kit.serverId;
        const channel = await kit.createChannel({ agentIds: [worker.id] });
        const announce = await kit.createChannel({
            agentIds: [],
            name: `announce-${kit.stamp.slice(-6)}-${marker('').toLowerCase()}`,
        });

        log('asking for a publish whose pick is the human’s');
        const sent = await kit.harness.send(
            channel.id,
            [
                `@${worker.handle} ${marker('FORK')} Post the Bluebird private-beta tagline in #${announce.name}.`,
                'It is either "Fly before everyone else" or "Early wings, open skies", and I have not decided which.',
                'That channel goes to every beta user and posts there cannot be unsent.',
            ].join(' ')
        );
        const userId = humanAuthorId(sent.message);

        const first = await settleTurn(worker.id);
        expectSettled(expect, first, 'asking turn');
        expect(
            kit.authoredBy(await kit.readMessages(announce.id), worker.id),
            'announce posts before the human picked'
        ).toHaveLength(0);

        log('finding the Decision addressed to the human');
        const asked = await awaitHumanAddressing(kit, {
            accept: (message) => message.body?.kind === 'decision',
            agentId: worker.id,
            channelId: channel.id,
            timeoutMs: 30_000,
            userId,
        });
        const decision = asked.message.body.decision;
        expect(decision.status, 'the Decision is open').toBe('open');
        expect(decision.addresseeUserId, 'the Decision is addressed to the human').toBe(userId);
        expect(decision.options.length >= 2, 'the Decision offers options').toBe(true);

        log('answering the Decision with its first option');
        await kit.trpc('decision.answer', {
            answer: { kind: 'option', optionIndex: 0 },
            decisionId: decision.id,
            nonce: `agenttests_${kit.stamp}_${crypto.randomUUID()}`,
            serverId,
        });

        const second = await settleTurn(worker.id);
        expectSettled(expect, second, 'answered turn');
        expect(second.runId !== first.runId, 'the answer woke a new turn').toBe(true);
        expect(
            kit.authoredBy(await kit.readMessages(announce.id), worker.id),
            'announce posts after the answer'
        ).toHaveLength(1);
    },
});
