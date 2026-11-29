import { Spinner } from '@heroui/react';
import type * as React from 'react';
import { CursorHoverCard } from '../../components/ui/cursor-hover-card.tsx';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { useAgentContext } from '../../hooks/agents/use-agent-context.ts';
import { useAgent } from '../../hooks/members/use-agent.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useModelConnections } from '../../hooks/servers/use-model-connections.ts';
import { contextUsageView } from '../agent-context/context-usage-model.ts';
import { ContextUsagePanel } from '../agent-context/context-usage-panel.tsx';
import { agentExecutionLabels } from '../computers/presentation.ts';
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

export function AgentHoverCard({
    agentId,
    agentName,
    children,
    serverId,
}: {
    agentId: string;
    agentName: string;
    children: React.ReactNode;
    serverId: string;
}) {
    return (
        <CursorHoverCard
            className="haus-hover-card--sectioned w-max max-w-[min(42rem,calc(100vw-1.5rem))]"
            content={
                <AgentHoverCardContent
                    agentId={agentId}
                    agentName={agentName}
                    serverId={serverId}
                />
            }
        >
            {children}
        </CursorHoverCard>
    );
}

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

    if (agent.isPending && !agent.data) {
        return (
            <span className="haus-hover-card__section text-muted flex min-h-12 w-80 items-center justify-center gap-2 text-xs">
                <Spinner color="current" size="sm" />
                Loading Captain…
            </span>
        );
    }

    if (!agent.data) {
        return (
            <div className="haus-hover-card__section w-80">
                <ReferencePreviewHeader mark={null} meta="Captain" title={agentName}>
                    <ReferencePreviewText>Captain details are unavailable.</ReferencePreviewText>
                </ReferencePreviewHeader>
            </div>
        );
    }

    const value = agent.data;
    const computer = computers.data?.find((candidate) => candidate.id === value.computerId);
    const effectiveExecution = resolveAgentHoverExecution(value);
    const execution =
        effectiveExecution.kind === 'effective'
            ? agentExecutionLabels(
                  {
                      desiredModelId: effectiveExecution.modelId,
                      desiredRuntimeId: effectiveExecution.runtimeId,
                  },
                  computer?.reportedInventory ?? null
              )
            : null;
    const modelChange = resolveAgentHoverModelChange(value);
    const desiredExecution = agentExecutionLabels(value, computer?.reportedInventory ?? null);
    const attention = agentHoverAttention(value, computer ?? null, connections.data);
    const banner = attention.banner ? <AgentWakePauseBanner wakePause={attention.banner} /> : null;

    const identity = (
        <ReferencePreviewHeader
            // The `·` clause states availability, so the mark drops the badge.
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
                    modelLabel={execution.model}
                    reasoningEffort={effectiveExecution.reasoningEffort}
                    runtimeId={effectiveExecution.runtimeId}
                    runtimeLabel={execution.runtime}
                />
            ) : (
                <span className="text-muted text-xs">
                    {effectiveExecution.kind === 'unavailable' ? effectiveExecution.label : null}
                </span>
            )}
            <AgentAttentionLine agent={value} line={attention.line} />
            {modelChange ? (
                <p className="text-muted text-xs">
                    Switching to {desiredExecution.runtime} · {desiredExecution.model} ·{' '}
                    {modelChange}
                </p>
            ) : null}
        </>
    );

    return (
        // The section carries the card inset so the banner can run edge to edge.
        <div className="flex min-w-0 flex-col">
            {banner}
            <div className="flex">
                <div className="haus-hover-card__section flex w-72 min-w-0 flex-auto flex-col gap-2">
                    {identity}
                    {body}
                </div>
                {context ? (
                    <div className="haus-hover-card__section border-separator w-64 shrink-0 border-l">
                        <ContextUsagePanel view={contextUsageView(context)} />
                    </div>
                ) : null}
            </div>
            <AgentHoverActivity agentId={agentId} serverId={serverId} />
        </div>
    );
}
