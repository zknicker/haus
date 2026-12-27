export async function createEvalProject(harness, { agentIds, name }) {
    const { project } = await harness.trpc('project.create', { name, serverId: harness.serverId });
    for (const agentId of agentIds) {
        await harness.trpc('agent.setHome', {
            agentId,
            projectId: project.id,
            serverId: harness.serverId,
        });
    }
    return project;
}

export async function createEvalChannel(harness, { agentIds, name }) {
    const { chat } = await harness.trpc('chat.createChannel', {
        agentIds,
        name,
        serverId: harness.serverId,
    });
    return chat;
}
