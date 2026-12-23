import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { useAgentContext } from '../../hooks/agents/use-agent-context.ts';
import { useAgent } from '../../hooks/members/use-agent.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useModelConnections } from '../../hooks/servers/use-model-connections.ts';
import { contextUsageView } from '../agent-context/context-usage-model.ts';
import { ContextUsagePanel } from '../agent-context/context-usage-panel.tsx';
import {
    ReferencePreviewHeader,
    ReferencePreviewText,
} from '../mentions/reference-preview-header.tsx';
import { AgentExecutionChips } from './agent-execution-chips.tsx';
import { AgentHoverActivity } from './agent-hover-activity.tsx';
import {
    AgentAttentionLine,
    AgentWakePauseBanner,
    agentHoverAttention,
} from './agent-hover-attention.tsx';
import { agentHoverMeta } from './agent-hover-delegations.ts';
import {
    resolveAgentHoverExecution,
    resolveAgentHoverModelChange,
} from './agent-hover-execution.ts';
import { resolveRuntimeConfig } from './agent-profile/runtime-model.ts';

export function AgentHoverCardContent({
    agentId,
    agentName,
    serverId,
}: {
    agentId: string;
    agentName: string;
    serverId: string;
}) {
    const agent = useAgent(serverId, agentId);
    const computers = useComputers(serverId);
    const connections = useModelConnections(serverId);
    const context = useAgentContext(serverId, agentId);

    if (!agent.data) {
        return (
            <div className="haus-hover-card__section">
                <ReferencePreviewHeader mark={null} meta="Captain" title={agentName}>
                    {agent.isError ? (
                        <ReferencePreviewText>
                            Captain details are unavailable.
                        </ReferencePreviewText>
                    ) : null}
                </ReferencePreviewHeader>
            </div>
        );
    }

    const value = agent.data;
    const computer = computers.data?.find((candidate) => candidate.id === value.computerId);
    const catalog = connections.data?.runnerModels ?? [];
    const effectiveExecution = resolveAgentHoverExecution(value);
    const execution =
        effectiveExecution.kind === 'effective'
            ? resolveRuntimeConfig(
                  {
                      desiredModelId: effectiveExecution.modelId,
                      desiredRuntimeId: effectiveExecution.runtimeId,
                  },
                  catalog
              )
            : null;
    const modelChange = resolveAgentHoverModelChange(value);
    const desiredExecution = resolveRuntimeConfig(value, catalog);
    const attention = agentHoverAttention(value, computer ?? null, connections.data);
    const banner = attention.banner ? <AgentWakePauseBanner wakePause={attention.banner} /> : null;

    const identity = (
        <ReferencePreviewHeader
            mark={
                <EntityAvatar
                    className="shrink-0"
                    name={value.displayName}
                    size={18}
                    src={value.avatarUrl}
                />
            }
            meta={agentHoverMeta(value)}
            title={value.displayName}
        >
            {value.description ? (
                <ReferencePreviewText className="line-clamp-2">
                    {value.description}
                </ReferencePreviewText>
            ) : null}
        </ReferencePreviewHeader>
    );
    const body = (
        <>
            {effectiveExecution.kind === 'effective' && execution ? (
                <AgentExecutionChips
                    modelLabel={execution.modelLabel}
                    reasoningEffort={effectiveExecution.reasoningEffort}
                    runtimeId={effectiveExecution.runtimeId}
                    runtimeLabel={execution.runtimeLabel}
                />
            ) : (
                <span className="text-muted text-xs">
                    {effectiveExecution.kind === 'unavailable' ? effectiveExecution.label : null}
                </span>
            )}
            <AgentAttentionLine agent={value} line={attention.line} />
            {modelChange ? (
                <p className="text-muted text-xs">
                    Switching to {desiredExecution.runtimeLabel} · {desiredExecution.modelLabel} ·{' '}
                    {modelChange}
                </p>
            ) : null}
        </>
    );

    return (
        <div className="flex min-w-0 flex-col">
            {banner}
            <div className="haus-hover-card__section flex min-w-0 flex-col gap-2">
                {identity}
                {body}
            </div>
            {context ? (
                <div className="haus-hover-card__section border-separator border-t">
                    <ContextUsagePanel view={contextUsageView(context)} />
                </div>
            ) : null}
            <AgentHoverActivity agentId={agentId} serverId={serverId} />
        </div>
    );
}
