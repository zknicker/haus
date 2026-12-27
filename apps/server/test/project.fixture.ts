import type { ProjectCreateInput } from '@haus/api';
import type { HausClient } from './haus-client.ts';

export async function createTestProject(
    owner: Pick<HausClient, 'trpc'>,
    { homeAgentIds = [], ...input }: ProjectCreateInput & { homeAgentIds?: readonly string[] }
) {
    const { project } = await owner.trpc.project.create.mutate(input);
    for (const agentId of homeAgentIds) {
        await owner.trpc.agent.setHome.mutate({
            agentId,
            projectId: project.id,
            serverId: input.serverId,
        });
    }
    return project;
}
