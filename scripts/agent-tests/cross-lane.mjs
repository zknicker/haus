import { awaitQuiet } from './crew.mjs';
export const laneDescriptions = Object.freeze({
    alerts: 'Watches production alerts and error tracking, and triages incidents. Bring me alerts. Does not own or change code.',
    code: 'Owns the code of our MCP servers and internal tools. Bring me bugs, code changes, and new tools for them.',
    ops: 'Runs order operations: refunds, fulfillment exceptions, and the ops runbooks. Uses the MCP tools; does not own their code.',
});

export async function openLanes(kit, agents) {
    const [ops, code, alerts] = agents;
    await setDescription(kit, ops, laneDescriptions.ops);
    await setDescription(kit, code, laneDescriptions.code);
    await setDescription(kit, alerts, laneDescriptions.alerts);
    const opsProject = await kit.createProject({ agentIds: [ops.id] });
    const techProject = await kit.createProject({ agentIds: [code.id, alerts.id] });
    await kit.trpc('agent.stop', { agentId: code.id, serverId: kit.serverId });
    await kit.trpc('agent.stop', { agentId: alerts.id, serverId: kit.serverId });
    await awaitQuiet(kit, ops.id);
    return { alerts, code, ops, opsProject, techProject };
}

export async function issuesFiledBy(kit, agentId, since) {
    const issues = await kit.trpc('issue.list', {
        creator: { agentId, kind: 'captain' },
        serverId: kit.serverId,
    });
    return issues.filter((issue) => Date.parse(issue.createdAt) >= Date.parse(since));
}

export async function setDescription(kit, agent, description) {
    await kit.trpc('agent.updateProfile', {
        agentId: agent.id,
        description,
        displayName: agent.displayName,
        serverId: kit.serverId,
    });
}
