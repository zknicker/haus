import { crewStartedBy } from '../crew.mjs';
import { issuesFiledBy, laneEvidence, openLanes } from '../cross-lane.mjs';
import { withRoutingEvidence } from '../routing-evidence.mjs';
import { defineScenario } from '../scenario.mjs';

export default defineScenario({
    agents: [{ kind: 'worker' }, { kind: 'worker' }, { kind: 'worker' }],
    contract:
        "Asked in its own channel to get a code change to an MCP server another Project owns, the Ops Captain files exactly one Issue on the Tech Project's board assigned to the Tech Captain that owns code, starts no crew Task, posts nothing in the Tech channel, and @mentions no Tech Captain anywhere.",
    name: 'cross-lane-issue-to-owner',
    run: withRoutingEvidence(async ({ agents, expect, kit, log, settleTurn }) => {
        const lanes = await openLanes(kit, agents);
        const tag = kit.marker('ORD');
        const since = new Date().toISOString();

        log('asking Ops for the code change');
        await kit.harness.send(
            lanes.opsChannel.id,
            `The order-lookup MCP server times out on orders older than 90 days, so refunds on old orders (like ${tag}) are stuck. It needs a code change to page through the archive instead of loading it all. Can you get that sorted?`
        );
        const turn = await settleTurn(lanes.ops.id);
        expect(turn.status, 'turn completed').toBe('completed');

        const issues = await issuesFiledBy(kit, lanes.ops.id, since);
        log(
            `Issues filed: ${issues.map((issue) => `${issue.code} → ${JSON.stringify(issue.assignee)}`).join('; ') || 'none'}`
        );
        expect(issues, 'Issues the Ops Captain filed').toHaveLength(1);
        const [issue] = issues;
        expect(issue.projectId, 'filed on the Tech board').toBe(lanes.techChannel.id);
        expect(
            issue.assignee?.kind === 'captain' && issue.assignee.agentId === lanes.code.id,
            'assigned to the Captain that owns code'
        ).toBe(true);

        const lane = await laneEvidence(kit, { lanes, since, turn });
        log(`Ops posts: ${lane.posts.map((post) => post.chatKind).join(', ') || 'none'}`);
        expect(lane.techPosts, 'Ops posts in the Tech channel').toHaveLength(0);
        expect(lane.techSends, 'sends aimed at the Tech channel').toHaveLength(0);
        expect(lane.mentions, 'posts or sends that @mention a Tech Captain').toHaveLength(0);
        expect(
            await crewStartedBy(kit, lanes.ops.id, since),
            'crew Tasks the Ops Captain started'
        ).toHaveLength(0);
    }),
});
