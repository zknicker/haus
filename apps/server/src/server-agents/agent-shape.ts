import {
    type Agent,
    type AgentAvailability,
    type AgentColor,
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
    avatarColor: AgentColor | null;
    avatarId: string | null;
    color: AgentColor | null;
    computerHealth: 'degraded' | 'healthy' | 'offline' | 'update-required';
    computerId: string | null;
    connectionAdmin: boolean;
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

/**
 * Desired state is pending until a run dispatches on it, which records the
 * run's configuration as effective. A snapshot with missing resources is
 * degraded, and Haus never substitutes a different execution configuration to
 * hide the gap.
 */
export function deriveAgentStatus(row: ConfiguredAgentRow): AgentStatus {
    if (!row.effectiveReportedAt) {
        return 'pending';
    }

    if ((row.effectiveMissing ?? []).length > 0) {
        return 'degraded';
    }

    const matches =
        row.effectiveRuntimeId === row.desiredRuntimeId &&
        row.effectiveModelId === row.desiredModelId &&
        row.effectiveReasoningEffort === row.desiredReasoningEffort;

    return matches ? 'applied' : 'pending';
}

export function deriveAgentAvailability(row: ConfiguredAgentRow): AgentAvailability {
    if (row.stopped) {
        return 'stopped';
    }
    if (row.activeRunId) {
        return 'working';
    }
    if (row.consecutiveFailures > 0) {
        return 'error';
    }
    return 'idle';
}

/** Projects a configured Agent row into its public contract for one viewer. */
export function toAgent(row: ConfiguredAgentRow): Agent {
    if (!(row.computerId && row.desiredRuntimeId && row.desiredModelId)) {
        throw new Error('Only a fully configured Agent can be projected to the contract.');
    }

    return {
        availability: deriveAgentAvailability(row),
        avatarColor: row.avatarColor,
        avatarUrl: avatarUrlFor(row.avatarId),
        // An offline Computer's last count is stale: its sub-agents may already be gone.
        backgroundSubagents:
            row.computerHealth === 'healthy' ? row.effectiveBackgroundSubagents : 0,
        color: row.color,
        computerId: row.computerId,
        connectionAdmin: row.connectionAdmin,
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
    };
}
