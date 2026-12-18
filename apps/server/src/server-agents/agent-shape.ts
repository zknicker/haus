import {
    type Agent,
    type AgentAvailability,
    type AgentColor,
    type AvatarColor,
    type AgentReasoningEffort,
    type AgentStatus,
    type HausAgentStatus,
    hausAgentVersion,
} from '@haus/api';
import { toWakePause, type WakeState } from '../agent-delivery/wake-pause.ts';
import { avatarUrlFor } from '../avatars/avatar-url.ts';

export interface ConfiguredAgentRow extends Pick<
    WakeState,
    | 'consecutiveFailures'
    | 'lastFailureAt'
    | 'lastFailureCode'
    | 'lastFailureKind'
    | 'pausedAt'
    | 'retryAfter'
> {
    activeRunId: string | null;
    avatarColor: AvatarColor | null;
    avatarId: string | null;
    color: AgentColor | null;
    computerHealth: 'degraded' | 'healthy' | 'offline' | 'update-required';
    computerId: string | null;
    connectionAdmin: boolean;
    proactiveWork: boolean;
    createdAt: Date;
    createdByAgentId: string | null;
    createdByUserId: string | null;
    description: string | null;
    desiredModelId: string | null;
    desiredReasoningEffort: AgentReasoningEffort;
    desiredRuntimeId: string | null;
    captainChatId: string | null;
    crewComputerId: string | null;
    crewModel: string | null;
    displayName: string;
    effectiveBackgroundSubagents: number;
    effectiveHausAgentAppliedAt: Date | null;
    effectiveHausAgentStatus: HausAgentStatus | null;
    effectiveHausAgentVersion: string | null;
    effectiveMissing: string[] | null;
    effectiveModelId: string | null;
    effectiveReasoningEffort: AgentReasoningEffort | null;
    effectiveReportedAt: Date | null;
    effectiveRuntimeId: string | null;
    handle: string;
    id: string;
    modelConnectionId: string | null;
    ownerUserId: string | null;
    serverId: string;
    stopped: boolean;
}

export function deriveAgentStatus(row: ConfiguredAgentRow) {
    if (!row.effectiveReportedAt) {
        return 'pending' satisfies AgentStatus;
    }

    if ((row.effectiveMissing ?? []).length > 0) {
        return 'degraded' satisfies AgentStatus;
    }

    const matches =
        row.effectiveRuntimeId === row.desiredRuntimeId &&
        row.effectiveModelId === row.desiredModelId &&
        row.effectiveReasoningEffort === row.desiredReasoningEffort;

    return (matches ? 'applied' : 'pending') satisfies AgentStatus;
}

export function deriveAgentAvailability(row: ConfiguredAgentRow) {
    if (row.stopped) {
        return 'stopped' satisfies AgentAvailability;
    }
    if (row.activeRunId) {
        return 'working' satisfies AgentAvailability;
    }
    if (row.consecutiveFailures > 0) {
        return 'error' satisfies AgentAvailability;
    }
    return 'idle' satisfies AgentAvailability;
}

export function toAgent(row: ConfiguredAgentRow) {
    if (!(row.computerId && row.desiredRuntimeId && row.desiredModelId)) {
        throw new Error('Only a fully configured Agent can be projected to the contract.');
    }

    return {
        availability: deriveAgentAvailability(row),
        avatarColor: row.avatarColor,
        avatarUrl: avatarUrlFor(row.avatarId),
        backgroundSubagents:
            row.computerHealth === 'healthy' ? row.effectiveBackgroundSubagents : 0,
        color: row.color,
        computerId: row.computerId,
        connectionAdmin: row.connectionAdmin,
        proactiveWork: row.proactiveWork,
        createdAt: row.createdAt.toISOString(),
        createdByAgentId: row.createdByAgentId ?? null,
        createdByUserId: row.createdByUserId ?? null,
        description: row.description,
        desiredModelId: row.desiredModelId,
        desiredReasoningEffort: row.desiredReasoningEffort,
        desiredRuntimeId: row.desiredRuntimeId,
        displayName: row.displayName,
        captainChatId: row.captainChatId,
        crewComputerId: row.crewComputerId,
        crewModel: row.crewModel,
        effectiveModelId: row.effectiveModelId,
        effectiveReasoningEffort: row.effectiveReasoningEffort,
        effectiveReportedAt: row.effectiveReportedAt?.toISOString() ?? null,
        effectiveRuntimeId: row.effectiveRuntimeId,
        hausAgent: {
            appliedAt: row.effectiveHausAgentAppliedAt?.toISOString() ?? null,
            appliedVersion: row.effectiveHausAgentVersion,
            currentVersion: hausAgentVersion,
            status:
                row.effectiveHausAgentVersion === hausAgentVersion
                    ? 'current'
                    : row.effectiveHausAgentStatus === 'failed'
                      ? 'failed'
                      : 'pending',
        },
        handle: row.handle,
        id: row.id,
        missingResources: row.effectiveMissing ?? [],
        modelConnectionId: row.modelConnectionId,
        ownerUserId: row.ownerUserId,
        serverId: row.serverId,
        status: deriveAgentStatus(row),
        wakePause: toWakePause(row),
    } satisfies Agent;
}
