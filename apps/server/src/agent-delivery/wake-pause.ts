import {
    type AgentTurnSummary,
    type AgentWakePause,
    agentTurnFailureCodeSchema,
    agentTurnFailureKindSchema,
} from '@haus/api';
import { shouldRetryFailure } from './failure-policy.ts';
import { failureBackoffMs, rateLimitBackoffMs } from './retry-policy.ts';

export const sameFailurePauseThreshold = 3;
export const failurePauseThreshold = 5;

const hourMs = 60 * 60_000;
export const probeDelaysMs = [hourMs, 4 * hourMs, 24 * hourMs] as const;

export interface WakeState {
    consecutiveFailures: number;
    failureFingerprint: string | null;
    lastFailureAt: Date | null;
    lastFailureCode: string | null;
    lastFailureKind: string | null;
    pausedAt: Date | null;
    pauseStep: number | null;
    retryAfter: Date | null;
    sameFailureStreak: number;
}

export interface TurnFailure {
    failureCode?: AgentTurnSummary['failureCode'];
    failureFingerprint?: AgentTurnSummary['failureFingerprint'];
    failureKind?: AgentTurnSummary['failureKind'];
    rateLimitStreak: number;
}

export const releasedWakeState: WakeState = {
    consecutiveFailures: 0,
    failureFingerprint: null,
    lastFailureAt: null,
    lastFailureCode: null,
    lastFailureKind: null,
    pausedAt: null,
    pauseStep: null,
    retryAfter: null,
    sameFailureStreak: 0,
};

export function nextWakeState(
    state: WakeState,
    failure: TurnFailure,
    now: Date,
    random: () => number = Math.random
) {
    if (failure.failureKind === 'rate-limit') {
        const attempt = Math.max(1, failure.rateLimitStreak);
        return {
            ...state,
            retryAfter: after(now, rateLimitBackoffMs(attempt, random)),
        } satisfies WakeState;
    }
    const fingerprint = failureFingerprintOf(failure);
    const counted: WakeState = {
        ...state,
        consecutiveFailures: state.consecutiveFailures + 1,
        failureFingerprint: fingerprint,
        lastFailureAt: now,
        lastFailureCode: failure.failureCode ?? null,
        lastFailureKind: failure.failureKind ?? 'unknown',
        sameFailureStreak:
            state.failureFingerprint === fingerprint ? state.sameFailureStreak + 1 : 1,
    };
    if (state.pausedAt) {
        const pauseStep = Math.min((state.pauseStep ?? 0) + 1, probeDelaysMs.length - 1);
        return {
            ...counted,
            pauseStep,
            retryAfter: after(now, probeDelaysMs[pauseStep] ?? 0),
        } satisfies WakeState;
    }
    if (
        !shouldRetryFailure(failure.failureKind) ||
        counted.sameFailureStreak >= sameFailurePauseThreshold ||
        counted.consecutiveFailures >= failurePauseThreshold
    ) {
        return {
            ...counted,
            pausedAt: now,
            pauseStep: 0,
            retryAfter: after(now, probeDelaysMs[0]),
        } satisfies WakeState;
    }
    return {
        ...counted,
        retryAfter: after(now, failureBackoffMs(counted.consecutiveFailures, random)),
    } satisfies WakeState;
}

export function toWakePause(
    row: Pick<
        WakeState,
        | 'consecutiveFailures'
        | 'lastFailureAt'
        | 'lastFailureCode'
        | 'lastFailureKind'
        | 'pausedAt'
        | 'retryAfter'
    > & { activeRunId: string | null }
) {
    if (!row.pausedAt) {
        return null;
    }
    if (!(row.lastFailureAt && row.lastFailureKind) || row.consecutiveFailures < 1) {
        throw new Error('A paused Agent must record the failure that paused it.');
    }
    return {
        failureCount: row.consecutiveFailures,
        lastFailure: {
            at: row.lastFailureAt.toISOString(),
            code: row.lastFailureCode
                ? agentTurnFailureCodeSchema.parse(row.lastFailureCode)
                : null,
            kind: agentTurnFailureKindSchema.parse(row.lastFailureKind),
        },
        nextProbeAt: row.activeRunId ? null : (row.retryAfter?.toISOString() ?? null),
        pausedAt: row.pausedAt.toISOString(),
    } satisfies AgentWakePause | null;
}

function failureFingerprintOf(failure: TurnFailure) {
    return (
        failure.failureFingerprint ??
        `${failure.failureKind ?? 'unknown'}/${failure.failureCode ?? 'none'}`
    );
}

function after(now: Date, ms: number) {
    return new Date(now.getTime() + ms);
}
