import type { createClient } from './server.ts';

type CreateAgentRequest = Parameters<
    ReturnType<typeof createClient>['agent']['create']['mutate']
>[0];

const captainsProject = { color: 'sky', icon: 'Telescope01Icon', key: 'CAP', name: 'captains' };

export async function createHomedAgent(
    client: ReturnType<typeof createClient>,
    input: Omit<CreateAgentRequest, 'homeProjectId'>
) {
    const homeProjectId = await captainsProjectId(client, input.serverId);
    return await client.agent.create.mutate({ ...input, homeProjectId });
}

async function captainsProjectId(client: ReturnType<typeof createClient>, serverId: string) {
    const projects = await client.project.list.query({ serverId });
    return (
        projects.find((project) => project.name === captainsProject.name)?.id ??
        (await client.project.create.mutate({ ...captainsProject, serverId })).project.id
    );
}
