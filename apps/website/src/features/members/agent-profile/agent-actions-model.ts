import { driveDeletedRetentionDays } from '@haus/api';
import type { ServerDetail } from '../../../lib/haus-server.tsx';

export const agentActions = ['stop', 'restart', 'fresh-session', 'full-reset', 'delete'] as const;

export type AgentAction = (typeof agentActions)[number];

export function canRunAgentActions(role: ServerDetail['role']) {
    return role === 'admin' || role === 'owner';
}

export function disabledAgentActions(input: { isPending: boolean; isRunning: boolean }) {
    if (input.isPending) {
        return [...agentActions] satisfies AgentAction[];
    }
    return (input.isRunning ? [] : ['stop']) satisfies AgentAction[];
}

export function fullResetConfirmation(displayName: string) {
    return `Deletes ${displayName}'s memory, notes, skills and rules, then restores a starter MEMORY.md and the factory skills in a fresh session. You can restore any of them from Recently deleted in Drive for ${driveDeletedRetentionDays} days. To restore MEMORY.md or a factory skill, move or rename the new file at that path first.`;
}
