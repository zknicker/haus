import { useAgentAppearances } from '../../hooks/members/use-agents.ts';
import { useServerContext } from '../servers/server-context.ts';

export function useDecisionCaptain(name: string) {
    const { server } = useServerContext();
    const captain = useAgentAppearances(server.id).find((agent) => agent.displayName === name);
    return { avatarUrl: captain?.avatarUrl ?? null, id: captain?.id, name };
}
