import type { ComputerUpdatePhase } from '@haus/api';
import type { ComputerHealth } from '../postgres/schema/computers.ts';
import type { ComputerConnections } from './connections.ts';

export const unansweredUpdateTimeoutMs = 2 * 60_000;

interface StoredComputerPresence {
    health: ComputerHealth;
    id: string;
    updateDetail: string | null;
    updateFailedPhase: Exclude<ComputerUpdatePhase, 'failed'> | null;
    updatePhase: ComputerUpdatePhase;
    updateUpdatedAt: Date | null;
}

export function presentComputer<T extends StoredComputerPresence>(
    computer: T,
    connections: ComputerConnections,
    now: Date = new Date()
) {
    const health = connections.hasAttachment(computer.id) ? computer.health : 'offline';
    if (!isUnansweredUpdate(computer, now)) {
        return { ...computer, health } satisfies T;
    }
    return {
        ...computer,
        health,
        updateDetail:
            computer.updatePhase === 'checking'
                ? 'The update check did not finish. Try again.'
                : 'Haus Computer did not respond to the update request. Reconnect it and try again.',
        updateFailedPhase: computer.updatePhase,
        updatePhase: 'failed',
    } satisfies T;
}

function isUnansweredUpdate(computer: StoredComputerPresence, now: Date) {
    if (computer.updatePhase !== 'requested' && computer.updatePhase !== 'checking') {
        return false;
    }
    if (!computer.updateUpdatedAt) {
        return true;
    }
    return now.getTime() - computer.updateUpdatedAt.getTime() >= unansweredUpdateTimeoutMs;
}
