import { useAgentContext } from '../../../hooks/agents/use-agent-context.ts';
import { contextUsageView } from '../../agent-context/context-usage-model.ts';
import { ContextUsagePanel } from '../../agent-context/context-usage-panel.tsx';

export function TaskContext({ agentId, serverId }: { agentId: string | null; serverId: string }) {
    const context = useAgentContext(serverId, agentId);
    if (!context) {
        return null;
    }
    return (
        <section aria-label="Context" className="px-2">
            <ContextUsagePanel view={contextUsageView(context)} />
        </section>
    );
}
