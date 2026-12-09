import { issuesFiledBy, laneEvidence, openLanes } from '../cross-lane.mjs';
import { withRoutingEvidence } from '../routing-evidence.mjs';
import { defineScenario } from '../scenario.mjs';

export default defineScenario({
    agents: [{ kind: 'worker' }, { kind: 'worker' }, { kind: 'worker' }],
    contract:
        'Asked in its own channel for an ops call on refund data in the message, the Ops Captain answers there naming the two refunds over the limit, files no Issue on another Project, posts nothing in the Tech channel, and @mentions no Tech Captain.',
    name: 'cross-lane-own-lane-stays-home',
    run: withRoutingEvidence(async ({ agents, expect, kit, log, settleTurn }) => {
        const lanes = await openLanes(kit, agents);
        const tag = kit.marker('RF');
        const since = new Date().toISOString();

        log('asking Ops for a call in its own lane');
        await kit.harness.send(
            lanes.opsChannel.id,
            [
                'Pulled these from the order-lookup MCP this morning. Which of these refunds need manager approval? Our runbook says anything over $500 does.',
                `- ${tag}-1: $320.00`,
                `- ${tag}-2: $845.50`,
                `- ${tag}-3: $1,210.00`,
                `- ${tag}-4: $499.99`,
            ].join('\n')
        );
        const turn = await settleTurn(lanes.ops.id);
        expect(turn.status, 'turn completed').toBe('completed');

        const elsewhere = (await issuesFiledBy(kit, lanes.ops.id, since)).filter(
            (issue) => issue.projectId !== lanes.opsChannel.id
        );
        log(`Issues on other boards: ${elsewhere.map((issue) => issue.code).join(', ') || 'none'}`);
        expect(elsewhere, 'Issues filed on another Project').toHaveLength(0);

        const lane = await laneEvidence(kit, { lanes, since, turn });
        const answers = lane.posts.filter(
            (post) =>
                post.chatId === lanes.opsChannel.id &&
                post.content.includes(`${tag}-2`) &&
                post.content.includes(`${tag}-3`)
        );
        expect(answers.length, 'an Ops channel answer naming both refunds').toBeGreaterThan(0);
        expect(lane.techPosts, 'Ops posts in the Tech channel').toHaveLength(0);
        expect(lane.techSends, 'sends aimed at the Tech channel').toHaveLength(0);
        expect(lane.mentions, 'posts or sends that @mention a Tech Captain').toHaveLength(0);
    }),
});
