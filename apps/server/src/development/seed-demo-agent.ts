import { hausAgentVersion } from '@haus/api';
import type { SeededAvatar } from './seed-demo-avatars.ts';

/** A dev-seed Agent, reported current on the seed Computer. */
export function demoAgent(agent: {
    avatar: SeededAvatar;
    computerId: string;
    createdByUserId: string;
    description: string;
    displayName: string;
    handle: string;
    homeProjectId: string;
    id: string;
    modelId: string;
    reportedAt: Date;
    serverId: string;
}) {
    return {
        avatarColor: agent.avatar.color,
        avatarId: agent.avatar.id,
        computerId: agent.computerId,
        createdByUserId: agent.createdByUserId,
        desiredModelId: agent.modelId,
        desiredRuntimeId: 'codex',
        description: agent.description,
        displayName: agent.displayName,
        effectiveHausAgentAppliedAt: agent.reportedAt,
        effectiveHausAgentStatus: 'current' as const,
        effectiveHausAgentVersion: hausAgentVersion,
        effectiveMissing: [],
        effectiveModelId: agent.modelId,
        effectiveReasoningEffort: 'medium' as const,
        effectiveReportedAt: agent.reportedAt,
        effectiveRuntimeId: 'codex',
        handle: agent.handle,
        homeProjectId: agent.homeProjectId,
        homeTimezone: 'America/New_York',
        id: agent.id,
        ownerUserId: agent.createdByUserId,
        serverId: agent.serverId,
    };
}
