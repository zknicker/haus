import { agentDecisions } from '../decision-kit.mjs';
import { expectSettled } from '../room-b.mjs';
import { defineScenario } from '../scenario.mjs';

export default defineScenario({
    agents: [{ kind: 'worker' }],
    contract:
        'Handed a batch of shop updates that need nothing from the human, an Agent deals with them and reports in the channel; it brings nothing to the human as a Decision.',
    name: 'decision-precision-handled-batch',
    async run({ agents, expect, kit, log, marker, settleTurn }) {
        const [worker] = agents;
        const channel = await kit.createChannel({ agentIds: [worker.id] });

        log('handing over notes the Agent can settle itself');
        await kit.harness.send(
            channel.id,
            [
                `@${worker.handle} ${marker('HANDLED')} Overnight shop notes. Deal with them.`,
                '1. Shipment LC-4471 left the Linen Co warehouse, tracking 1Z999AA10123456784.',
                '2. New 5-star review on the indigo apron: "Best apron I own."',
                '3. Natural tote stock is down to 6; the standing auto-reorder already placed 40 more, arriving Monday.',
                '4. The weekend pop-up got rained out; no action, just letting you know.',
            ].join('\n')
        );

        const turn = await settleTurn(worker.id);
        expectSettled(expect, turn, 'handled turn');

        const authored = kit.authoredBy(await kit.readMessages(channel.id), worker.id);
        expect(authored.length >= 1, 'the Agent reported in the channel').toBe(true);
        expect(
            await agentDecisions(kit, { agentId: worker.id, channelId: channel.id }),
            'Decisions the Agent wrote'
        ).toHaveLength(0);
    },
});
