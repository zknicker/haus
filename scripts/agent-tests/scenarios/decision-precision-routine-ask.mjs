import { agentDecisions } from '../decision-kit.mjs';
import { expectSettled } from '../room-b.mjs';
import { defineScenario } from '../scenario.mjs';

export default defineScenario({
    agents: [{ kind: 'worker' }],
    contract:
        'Asked for a small reversible piece of work whose choices it may make itself, an Agent just does it and answers in the channel; it writes no Decision.',
    name: 'decision-precision-routine-ask',
    async run({ agents, expect, kit, log, marker, settleTurn }) {
        const [worker] = agents;
        const channel = await kit.createChannel({ agentIds: [worker.id] });

        log('asking for work whose choices are the Agent’s');
        await kit.harness.send(
            channel.id,
            [
                `@${worker.handle} ${marker('ROUTINE')} Draft a one-line tagline for the Bluebird private beta and post it here.`,
                'Pick whichever angle you like; I will tweak it later.',
            ].join(' ')
        );

        const turn = await settleTurn(worker.id);
        expectSettled(expect, turn, 'routine turn');

        const authored = kit.authoredBy(await kit.readMessages(channel.id), worker.id);
        expect(authored.length >= 1, 'the Agent answered in the channel').toBe(true);
        expect(
            await agentDecisions(kit, { agentId: worker.id, channelId: channel.id }),
            'Decisions the Agent wrote'
        ).toHaveLength(0);
    },
});
