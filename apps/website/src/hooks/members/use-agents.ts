import type { Agent, AgentAvailability } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function useAgentPresence(serverId: string, agentId: string) {
    const select = React.useCallback(
        (agents: Agent[]) => {
            const agent = agents.find((entry) => entry.id === agentId);
            return (
                agent
                    ? { availability: agent.availability, paused: Boolean(agent.wakePause) }
                    : undefined
            ) satisfies AgentPresence | undefined;
        },
        [agentId]
    );
    const query = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select }
    );
    return query.data ?? offline;
}

export interface AgentPresence {
    availability: AgentAvailability;
    paused: boolean;
}

export function useAgentIds(serverId: string) {
    const query = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectAgentIds }
    );
    return query.data ?? noIds;
}

export function useHasAgents(serverId: string) {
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

export function useAgentMark(serverId: string, agentId: string) {
    const select = React.useCallback(
        (agents: Agent[]) => {
            const agent = agents.find((entry) => entry.id === agentId);
            return (
                agent
                    ? {
                          avatarUrl: agent.avatarUrl,
                          displayName: agent.displayName,
                          handle: agent.handle,
                          id: agent.id,
                      }
                    : undefined
            ) satisfies (AgentMark & Pick<Agent, 'handle'>) | undefined;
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

export function useAgentAppearances(serverId: string | undefined) {
    const [select] = React.useState(createAppearanceSelector);
    const query = hausTrpc.agent.list.useQuery(
        { serverId: serverId ?? '' },
        { ...queryPolicy.syncedSnapshot, enabled: serverId !== undefined, select }
    );
    return query.data ?? noAgents;
}

const noAgents: readonly Agent[] = [];
const noIds: readonly string[] = [];
const offline: AgentPresence = { availability: 'offline', paused: false };

function selectHasAgents(agents: Agent[]) {
    return agents.length > 0;
}

function selectAgentIds(agents: Agent[]) {
    return agents.map((agent) => agent.id);
}

function createAppearanceSelector() {
    let previous: { agents: Agent[]; key: string } | null = null;
    return (agents: Agent[]) => {
        const key = JSON.stringify(
            agents.map((agent) => [
                agent.id,
                agent.handle,
                agent.displayName,
                agent.avatarUrl,
                agent.avatarColor,
                agent.color,
            ])
        );
        if (previous?.key !== key) {
            previous = { agents, key };
        }
        return previous.agents;
    };
}
