import type { Agent } from '@haus/api';
import { CellError } from '../../../components/ui/cell-row.tsx';
import { useAgentHomeMove } from '../../../hooks/projects/use-agent-home-move.ts';
import { useProjects } from '../../../hooks/projects/use-projects.ts';
import { agentHomeProject } from '../../../lib/project-homes.ts';
import { ProjectCell } from '../../chats/project-cell.tsx';

export function AgentHomeProjectCell({ agent, canEdit }: { agent: Agent; canEdit: boolean }) {
    const projects = useProjects(agent.serverId);
    const move = useAgentHomeMove();
    const home = agentHomeProject(projects.data ?? [], agent.id);

    return (
        <>
            <ProjectCell
                isDisabled={!projects.data || move.isPending}
                isReadOnly={!canEdit}
                onSelect={(projectId) =>
                    move.mutate({ agentId: agent.id, projectId, serverId: agent.serverId })
                }
                serverId={agent.serverId}
                value={home?.chatId ?? null}
            />
            <CellError>{move.error?.message ?? projects.error?.message}</CellError>
        </>
    );
}
