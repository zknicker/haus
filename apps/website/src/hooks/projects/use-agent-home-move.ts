import { hausTrpc } from '../../lib/haus-server.tsx';
import { shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useAgentHomeMove(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        moveHome: (agentId: string, projectId: string) =>
            write({
                field: 'home',
                record: `agent:${agentId}`,
                send: () => client.agent.setHome.mutate({ agentId, projectId, serverId }),
                shows: [
                    shown(hausTrpc.project.list, { serverId }, (projects) =>
                        projects.map((project) => {
                            const others = project.homeAgentIds.filter((id) => id !== agentId);
                            return {
                                ...project,
                                homeAgentIds:
                                    project.chatId === projectId ? [...others, agentId] : others,
                            };
                        })
                    ),
                ],
            }),
    };
}
