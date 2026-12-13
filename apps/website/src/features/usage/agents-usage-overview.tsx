import type { Agent } from '@haus/api';
import { Skeleton } from '@heroui/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAgents } from '../../hooks/members/use-agents.ts';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { useUsage } from '../../hooks/servers/use-usage.ts';
import { computerLabel } from '../computers/presentation.ts';
import { SettingsPageColumn } from '../settings/layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../settings/layout/settings-page-header.tsx';
import { AgentUsageScopePicker } from '../stats/agent-usage-scope.tsx';
import { TokenUsageDashboard, TokenUsageRangePicker } from '../stats/token-usage-module.tsx';
import { buildTokenUsageView, type TokenUsageRange } from '../stats/token-usage-view.ts';
import { UsageEmptyCard } from './usage-empty.tsx';
import { ActiveUsageFilters, usageFilterChips } from './usage-filters.tsx';

export function AgentsUsageOverview({ serverId }: { serverId: string }) {
    const usage = useUsage(serverId);
    const agents = useAgents(serverId);
    const computers = useComputers(serverId);
    const [searchParams, setSearchParams] = useSearchParams();
    const requestedComputerId = searchParams.get('computer');
    const runtimeId = searchParams.get('runtime') || undefined;
    const selectedAgentId = searchParams.get('agent');
    const computer = computers.data?.find((item) => item.id === requestedComputerId);
    const computerId = computer?.id;
    const scope = useMemo(
        () =>
            buildUsageScope({
                agents: agents.data ?? [],
                computerId,
                requestedComputerId,
                runtimeId,
            }),
        [agents.data, computerId, requestedComputerId, runtimeId]
    );
    const isFilterPending = isUsageFilterPending({
        agents,
        computers,
        requestedComputerId,
        selectedAgentId,
    });
    const filterChips = usageFilterChips({
        agentsPending: agents.isPending,
        computerLabel: computer ? computerLabel(computer) : undefined,
        computersPending: computers.isPending,
        requestedAgentId: selectedAgentId,
        requestedComputerId,
        resolvedAgent: (agents.data ?? []).some((agent) => agent.id === selectedAgentId),
        runtimeId,
    });
    const [days, setDays] = useState<TokenUsageRange>(30);
    const selectAgent = (agentId: null | string) =>
        setSearchParams((params) => withAgentParam(params, agentId), { replace: true });
    const tokenUsage = usage.data?.tokenUsage;
    const view = useMemo(
        () =>
            tokenUsage && !isFilterPending
                ? buildTokenUsageView(tokenUsage, days, selectedAgentId, new Date(), scope)
                : null,
        [days, isFilterPending, scope, selectedAgentId, tokenUsage]
    );

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Usage" />
            {filterChips.length > 0 ? (
                <ActiveUsageFilters
                    chips={filterChips}
                    onRemove={(key) =>
                        setSearchParams(
                            (params) => {
                                const next = new URLSearchParams(params);
                                next.delete(key);
                                return next;
                            },
                            { replace: true }
                        )
                    }
                />
            ) : null}
            {isFilterPending ? (
                <TokenUsageSkeleton />
            ) : view ? (
                <TokenUsageDashboard
                    controls={
                        <>
                            <TokenUsageRangePicker days={days} onChange={setDays} />
                            {view.agents.length > 0 ? (
                                <AgentUsageScopePicker
                                    agents={view.agents}
                                    onSelect={selectAgent}
                                    selectedAgentId={view.selectedAgent?.agentId ?? null}
                                />
                            ) : null}
                        </>
                    }
                    view={view}
                />
            ) : usage.data ? (
                <UsageEmptyCard
                    description="Usage will appear after a Captain completes a model turn."
                    title="No Captain usage yet"
                />
            ) : usage.error ? (
                <UsageEmptyCard description={usage.error.message} title="Usage unavailable" />
            ) : (
                <TokenUsageSkeleton />
            )}
        </SettingsPageColumn>
    );
}

function isUsageFilterPending({
    agents,
    computers,
    requestedComputerId,
    selectedAgentId,
}: {
    agents: ReturnType<typeof useAgents>;
    computers: ReturnType<typeof useComputers>;
    requestedComputerId: string | null;
    selectedAgentId: string | null;
}) {
    return (
        (Boolean(requestedComputerId) &&
            ((!agents.data && agents.isPending) || (!computers.data && computers.isPending))) ||
        (Boolean(selectedAgentId) && agents.isPending)
    );
}

function withAgentParam(params: URLSearchParams, agentId: null | string) {
    const next = new URLSearchParams(params);
    if (agentId) {
        next.set('agent', agentId);
    } else {
        next.delete('agent');
    }
    return next;
}

function buildUsageScope({
    agents,
    computerId,
    requestedComputerId,
    runtimeId,
}: {
    agents: readonly Agent[];
    computerId: string | undefined;
    requestedComputerId: string | null;
    runtimeId: string | undefined;
}) {
    return {
        agentIds: requestedComputerId
            ? computerId
                ? agents.filter((agent) => agent.computerId === computerId).map((agent) => agent.id)
                : []
            : undefined,
        knownAgents: agents.map((agent) => ({
            agentAvatarUrl: agent.avatarUrl,
            agentHandle: agent.handle,
            agentId: agent.id,
            agentName: agent.displayName,
        })),
        runtimeId,
    };
}

function TokenUsageSkeleton() {
    return (
        <div aria-busy="true" className="grid gap-4">
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-96 w-full rounded-2xl" />
        </div>
    );
}
