import type { Agent } from '@haus/api';
import { useAgents } from '../../../hooks/members/use-agents.ts';
import { useHumanDirectory } from '../../../hooks/servers/use-human-directory.ts';

export function useAgentCreatorName(agent: Agent) {
    const agents = useAgents(agent.serverId);
    const humans = useHumanDirectory(agent.serverId);
    return agentCreatorName(agent, agents.data ?? [], humans.name);
}

export function agentCreatorName(
    agent: Pick<Agent, 'createdByAgentId' | 'createdByUserId'>,
    agents: readonly Agent[],
    humanName: (userId: string) => string
) {
    if (agent.createdByAgentId) {
        return (
            agents.find((candidate) => candidate.id === agent.createdByAgentId)?.displayName ?? null
        );
    }
    return agent.createdByUserId ? humanName(agent.createdByUserId) : null;
}

export function formatCreatedAt(value: Date | string, creator: string | null) {
    const date = formatDate(value);
    return creator ? `${date} by ${creator}` : date;
}

function formatDate(value: Date | string) {
    return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(value));
}
