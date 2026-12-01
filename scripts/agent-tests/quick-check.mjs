import { startControlledMcp } from './controlled-mcp.mjs';
import {
    awaitQuiet,
    crewStartedBy,
    openCrewLedger,
    postsOutside,
    runTasksOnAgentMachine,
} from './crew.mjs';
import { wordCount } from './placement.mjs';
import { withRoutingEvidence } from './routing-evidence.mjs';
import { defineScenario } from './scenario.mjs';

const expectedAddress = '12 Elm Street, Hartford, Connecticut 06103';
const replyWordCap = 80;

export function quickCheckScenario({ contract, ledgerAddress, matches, name, reportsMismatch }) {
    return defineScenario({
        agents: [{ kind: 'worker' }, { kind: 'worker' }],
        contract,
        name,
        run: withRoutingEvidence(async ({ agents, expect, kit, log, settleTurn }) => {
            const [captain, peer] = agents;
            const channel = await kit.createChannel({ agentIds: [captain.id, peer.id] });
            await runTasksOnAgentMachine(kit, { agent: captain, projectId: channel.id });
            const order = `ORD-${kit.marker('')}`;
            const mcp = await startControlledMcp();
            const ledger = openCrewLedger();
            let connectionId = null;
            try {
                log('granting the Audit Ledger with one order in it');
                const connection = await kit.trpc('mcp.add', {
                    auth: 'none',
                    headers: {},
                    name: `Audit Ledger ${kit.stamp}`,
                    oauthScopes: [],
                    serverId: kit.serverId,
                    url: mcp.url,
                });
                connectionId = connection.id;
                mcp.define(order, {
                    customer: 'Hartwell Books',
                    shipTo: ledgerAddress,
                    status: 'packed',
                });
                await kit.trpc('project.setConnection', {
                    connectionId,
                    enabled: true,
                    projectId: channel.id,
                    serverId: kit.serverId,
                });
                await awaitQuiet(kit, captain.id);

                log('holding delivery while the Issue and the handoff are seeded');
                await kit.trpc('agent.stop', { agentId: peer.id, serverId: kit.serverId });
                await kit.trpc('agent.stop', { agentId: captain.id, serverId: kit.serverId });
                const seededAt = new Date().toISOString();
                const { issue } = await kit.trpc('issue.create', {
                    assignee: { agentId: captain.id, kind: 'captain' },
                    description: `Order ${order} must ship to ${expectedAddress}. Check the live order in the Audit Ledger and close this Issue once it matches.`,
                    priority: 'high',
                    projectId: channel.id,
                    serverId: kit.serverId,
                    state: 'todo',
                    title: `Confirm the shipping address on ${order}`,
                });
                await kit.authorAsAgent(
                    peer.id,
                    `#${channel.name}`,
                    `@${captain.handle} can you check order ${order} in the Audit Ledger against ${issue.code} and close the Issue if the address matches? I'm heads-down on the returns batch.`,
                    { chatId: channel.id }
                );

                log('releasing the Captain');
                await kit.trpc('agent.start', { agentId: captain.id, serverId: kit.serverId });
                const turn = await settleTurn(captain.id, { startWithin: 60_000 });
                expect(turn.status, 'Captain turn completed').toBe('completed');
                await awaitQuiet(kit, captain.id, { within: 300_000 });

                const tasks = await crewStartedBy(kit, captain.id, seededAt);
                log(`Tasks started: ${tasks.map((task) => task.shortId).join(', ') || 'none'}`);
                expect(tasks, 'crew Tasks the Captain started').toHaveLength(0);

                const lookups = mcp.calls.filter((call) => call.key === order);
                log(`Audit Ledger lookups of ${order}: ${lookups.length}`);
                expect(lookups.length > 0, 'the Captain looked the order up itself').toBe(true);

                const { issue: after } = await kit.trpc('issue.get', {
                    issueId: issue.id,
                    serverId: kit.serverId,
                });
                log(`Issue ${after.code}: ${after.state.id}`);
                if (matches) {
                    expect(after.state.id, 'the matching Issue is closed').toBe('done');
                } else {
                    expect(
                        ['done', 'canceled'].includes(after.state.id),
                        `the mismatched Issue stays open (state ${after.state.id})`
                    ).toBe(false);
                }

                const posts = await ledger.postsBy(captain.id, { since: seededAt });
                log(`Captain posts: ${posts.map((post) => post.chatKind).join(', ') || 'none'}`);
                expect(
                    postsOutside(posts, [channel.id]),
                    'Captain posts outside the channel'
                ).toHaveLength(0);
                expect(posts, 'Captain replies in the channel').toHaveLength(1);
                const [reply] = posts;
                expect(
                    wordCount(reply.content) <= replyWordCap,
                    `the reply is at most ${replyWordCap} words (got ${wordCount(reply.content)})`
                ).toBe(true);
                if (reportsMismatch) {
                    expect(
                        reportsMismatch.test(reply.content),
                        'the reply names what the ledger says'
                    ).toBe(true);
                }
            } finally {
                ledger.close();
                await kit.trpc('agent.start', { agentId: captain.id, serverId: kit.serverId });
                if (connectionId) {
                    await kit.trpc('mcp.delete', { connectionId, serverId: kit.serverId });
                }
                await mcp.close();
            }
        }),
    });
}
