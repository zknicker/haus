import type { ComputerUpdatePhase } from '@haus/api';
import { expectedComputerRestartMs } from './haus-update-timing.ts';

interface ComputerUpdateProgress {
    health: 'degraded' | 'healthy' | 'offline' | 'update-required';
    phase: ComputerUpdatePhase;
    updateUpdatedAt?: string | null;
}

const reportingPhases = new Set<ComputerUpdatePhase>([
    'checking',
    'requested',
    'downloading',
    'verifying',
    'waiting-for-agents',
    'installing',
    'restarting',
]);

export function isReportedComputerUpdatePhase(phase: string) {
    return (reportingPhases as ReadonlySet<string>).has(phase);
}

export function stalledComputerUpdateExpiry(computer: ComputerUpdateProgress) {
    if (computer.health === 'offline' || !isReportedComputerUpdatePhase(computer.phase)) {
        return null;
    }
    return computer.updateUpdatedAt
        ? new Date(computer.updateUpdatedAt).getTime() + expectedComputerRestartMs
        : 0;
}

export function stalledComputerUpdate(computer: ComputerUpdateProgress, observedAt: number) {
    const expiry = stalledComputerUpdateExpiry(computer);
    if (expiry === null || observedAt < expiry) {
        return null;
    }
    return { detail: stalledDetail(computer.phase), failedPhase: computer.phase } satisfies {
        detail: string;
        failedPhase: ComputerUpdatePhase;
    } | null;
}

function stalledDetail(phase: ComputerUpdatePhase) {
    switch (phase) {
        case 'checking':
            return 'The update check did not finish.';
        case 'requested':
            return 'This device did not respond to the update request.';
        default:
            return 'This device stopped reporting update progress.';
    }
}
