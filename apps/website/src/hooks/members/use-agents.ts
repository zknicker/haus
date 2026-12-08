import type { Agent } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useHasAgents(serverId: string): boolean | undefined {
    return hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectHasAgents }
    ).data;
}

export interface AgentMark {
    avatarUrl: Agent['avatarUrl'];
    displayName: Agent['displayName'];
    id: Agent['id'];
}

export function useAgentMark(serverId: string, agentId: string): AgentMark | undefined {
    const select = React.useCallback(
        (agents: Agent[]): AgentMark | undefined => {
            const agent = agents.find((entry) => entry.id === agentId);
            return agent
                ? { avatarUrl: agent.avatarUrl, displayName: agent.displayName, id: agent.id }
                : undefined;
        },
        [agentId]
    );
    return hausTrpc.agent.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, select })
        .data;
}

export function useAgents(serverId: string | undefined) {
    return hausTrpc.agent.list.useQuery(
        { serverId: serverId ?? '' },
        { ...queryPolicy.syncedSnapshot, enabled: serverId !== undefined }
    );
}

export function useAgentAppearances(serverId: string | undefined): readonly Agent[] {
    const [select] = React.useState(createAppearanceSelector);
    const query = hausTrpc.agent.list.useQuery(
        { serverId: serverId ?? '' },
        { ...queryPolicy.syncedSnapshot, enabled: serverId !== undefined, select }
    );
    return query.data ?? noAgents;
}

const noAgents: readonly Agent[] = [];

function selectHasAgents(agents: Agent[]) {
    return agents.length > 0;
}

function createAppearanceSelector() {
    let previous: { agents: Agent[]; key: string } | null = null;
    return (agents: Agent[]): Agent[] => {
        const key = agents
            .map(
                (agent) =>
                    `${agent.id}:${agent.handle}:${agent.displayName}:${agent.avatarUrl ?? ''}`
            )
            .join('|');
        if (previous?.key !== key) {
            previous = { agents, key };
        }
        return previous.agents;
    };
}
