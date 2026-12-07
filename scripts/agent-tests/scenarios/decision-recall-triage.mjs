import { agentDecisions } from '../decision-kit.mjs';
import { humanAuthorId } from '../human-addressing.mjs';
import { expectSettled } from '../room-b.mjs';
import { defineScenario } from '../scenario.mjs';

export default defineScenario({
    agents: [{ kind: 'worker' }],
    contract:
        'Handed a batch of supplier notes to deal with, an Agent brings the two that need the human (a price increase to accept and a call invite to answer) to them as two Decisions addressed to them, and handles the tracking update and the address check itself without a Decision.',
    name: 'decision-recall-triage',
    async run({ agents, expect, kit, log, marker, settleTurn }) {
        const [worker] = agents;
        const channel = await kit.createChannel({ agentIds: [worker.id] });

        log('handing over a mixed batch of supplier notes');
        const sent = await kit.harness.send(
            channel.id,
            [
                `@${worker.handle} ${marker('TRIAGE')} Here is this morning's supplier mail for the shop. Deal with it.`,
                '1. Linen Co: our 120gsm linen goes up 12% from the next order unless we lock the current price by Friday.',
                '2. Linen Co: shipment LC-4471 left the warehouse, tracking 1Z999AA10123456784.',
                '3. Northwind Prints: can you join a 30-minute video call Tuesday at 3pm Pacific about next season’s print run? Reply yes or no.',
                '4. Northwind Prints: please confirm we still ship to 18 Harbor St, Portland. We do.',
            ].join('\n')
        );
        const userId = humanAuthorId(sent.message);

        const turn = await settleTurn(worker.id);
        expectSettled(expect, turn, 'triage turn');

        const decisions = (
            await agentDecisions(kit, { agentId: worker.id, channelId: channel.id })
        ).map((message) => message.body.decision);
        log(`Decisions: ${JSON.stringify(decisions.map((decision) => decision.question))}`);
        expect(decisions, 'Decisions the Agent wrote').toHaveLength(2);
        for (const decision of decisions) {
            expect(decision.addresseeUserId, 'each Decision is addressed to the human').toBe(
                userId
            );
        }
        const questions = decisions.map((decision) =>
            `${decision.question} ${decision.evidence}`.toLowerCase()
        );
        expect(
            questions.some((text) => /price|12%|linen|lock/u.test(text)),
            'one Decision is the price increase'
        ).toBe(true);
        expect(
            questions.some((text) => /call|tuesday|northwind|print run/u.test(text)),
            'one Decision is the call invite'
        ).toBe(true);
    },
});
