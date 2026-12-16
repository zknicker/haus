import {
    type AgentCommand,
    type AgentReasoningEffort,
    availableChipKinds,
    type ConnectionChipKind,
} from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, mcpConnectionsTable } from '../postgres/schema.ts';

export interface AgentDispatchConfig {
    agentConversationStyle: string | null;
    agentDescription: string | null;
    agentDisplayName: string;
    agentName: string;
    agentSignatureEmoji: string | null;
    brief: string | null;
    briefAuthorHandle: string | null;
    computerId: string | null;
    connectionChips: ConnectionChipKind[];
    desiredModelId: string | null;
    desiredReasoningEffort: AgentReasoningEffort;
    desiredRuntimeId: string | null;
    homeTimezone: string;
    retiredAt: Date | null;
    sessionGeneration: number;
    sessionResetKind: 'full' | 'session';
}

export async function readAgentDispatchConfig(db: HausDatabase, agentId: string) {
    const creator = alias(agentsTable, 'creator_agent');
    const [row] = await db
        .select({
            agentConversationStyle: agentsTable.conversationStyle,
            agentDescription: agentsTable.description,
            agentDisplayName: agentsTable.displayName,
            agentName: agentsTable.handle,
            agentSignatureEmoji: agentsTable.signatureEmoji,
            brief: agentsTable.brief,
            briefAuthorHandle: creator.handle,
            computerId: agentsTable.computerId,
            desiredModelId: agentsTable.desiredModelId,
            desiredReasoningEffort: agentsTable.desiredReasoningEffort,
            desiredRuntimeId: agentsTable.desiredRuntimeId,
            homeTimezone: agentsTable.homeTimezone,
            retiredAt: agentsTable.retiredAt,
            serverId: agentsTable.serverId,
            sessionGeneration: agentsTable.sessionGeneration,
            sessionResetKind: agentsTable.sessionResetKind,
        })
        .from(agentsTable)
        .leftJoin(
            creator,
            and(
                eq(creator.serverId, agentsTable.serverId),
                eq(creator.id, agentsTable.createdByAgentId)
            )
        )
        .where(eq(agentsTable.id, agentId))
        .limit(1);
    if (!row) {
        return null;
    }
    const { serverId, ...config } = row;
    const connections = await db
        .select({
            connected: mcpConnectionsTable.connected,
            preset: mcpConnectionsTable.preset,
            tools: mcpConnectionsTable.tools,
            url: mcpConnectionsTable.url,
        })
        .from(mcpConnectionsTable)
        .where(eq(mcpConnectionsTable.serverId, serverId));
    return {
        ...config,
        connectionChips: availableChipKinds(connections),
    } satisfies AgentDispatchConfig | null;
}

export interface ComputerAgentRow {
    agentDescription: string | null;
    agentId: string;
    agentName: string;
    brief: string | null;
    briefAuthorHandle: string | null;
    desiredModelId: string | null;
    desiredReasoningEffort: AgentReasoningEffort;
    desiredRuntimeId: string | null;
    kind: 'captain' | 'task';
    placementGeneration: number;
    retiredAt: Date | null;
    serverId: string;
    sessionGeneration: number;
    sessionResetKind: 'full' | 'session';
}

export async function listComputerAgents(db: HausDatabase, computerId: string) {
    const creator = alias(agentsTable, 'creator_agent');
    const rows = await db
        .select({
            agentDescription: agentsTable.description,
            agentId: agentsTable.id,
            agentName: agentsTable.displayName,
            brief: agentsTable.brief,
            briefAuthorHandle: creator.handle,
            desiredModelId: agentsTable.desiredModelId,
            desiredReasoningEffort: agentsTable.desiredReasoningEffort,
            desiredRuntimeId: agentsTable.desiredRuntimeId,
            kind: agentsTable.kind,
            placementGeneration: agentsTable.placementGeneration,
            retiredAt: agentsTable.retiredAt,
            sessionGeneration: agentsTable.sessionGeneration,
            sessionResetKind: agentsTable.sessionResetKind,
            serverId: agentsTable.serverId,
        })
        .from(agentsTable)
        .leftJoin(
            creator,
            and(
                eq(creator.serverId, agentsTable.serverId),
                eq(creator.id, agentsTable.createdByAgentId)
            )
        )
        .where(eq(agentsTable.computerId, computerId));
    return rows;
}

export function reconcileConfigureFrame(
    agent: ComputerAgentRow & { desiredModelId: string; desiredRuntimeId: string }
) {
    return {
        agentDescription: agent.agentDescription,
        agentId: agent.agentId,
        agentName: agent.agentName,
        brief: agent.brief,
        briefAuthorHandle: agent.briefAuthorHandle,
        modelId: agent.desiredModelId,
        reasoningEffort: agent.desiredReasoningEffort,
        runtimeId: agent.desiredRuntimeId,
        sessionGeneration: agent.sessionGeneration,
        sessionResetKind: agent.sessionResetKind,
        type: 'agent-configure',
    } satisfies AgentCommand;
}

export interface AgentConfigureRequest {
    agentDescription: string | null;
    agentId: string;
    agentName: string;
    computerId: string;
    modelId: string;
    reasoningEffort: AgentReasoningEffort;
    runtimeId: string;
}

export function startPromptFacts(
    config: Pick<
        AgentDispatchConfig,
        | 'agentConversationStyle'
        | 'agentDescription'
        | 'agentDisplayName'
        | 'agentSignatureEmoji'
        | 'connectionChips'
    >
) {
    return {
        ...(config.agentDescription ? { agentDescription: config.agentDescription } : {}),
        ...(config.agentConversationStyle
            ? { agentConversationStyle: config.agentConversationStyle }
            : {}),
        agentDisplayName: config.agentDisplayName,
        agentSignatureEmoji: config.agentSignatureEmoji,
        connectionChips: config.connectionChips,
    } satisfies {
        agentConversationStyle?: string;
        agentDescription?: string;
        agentDisplayName: string;
        agentSignatureEmoji: string | null;
        connectionChips: ConnectionChipKind[];
    };
}
