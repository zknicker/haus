import { createHash } from 'node:crypto';
import type { ReminderFireOutcome } from '../postgres/schema/reminders.ts';

export interface ReminderWakeState {
    consecutiveFailures: number;
    failAfter: number | null;
    failureStreakWoken: boolean;
    lastWakeOutputHash: string | null;
    wakeOnChange: boolean;
}

export interface ReminderWakeDecision {
    failureStreak: number | null;
    nextState: Pick<
        ReminderWakeState,
        'consecutiveFailures' | 'failureStreakWoken' | 'lastWakeOutputHash'
    >;
    outcome: ReminderFireOutcome;
    wake: boolean;
}

export function normalizeReminderScriptOutput(output: string) {
    return output
        .split(/\r\n|\r|\n/u)
        .map((line) => line.replace(/[ \t]+$/u, ''))
        .join('\n')
        .trim();
}

export function hashReminderScriptOutput(output: string) {
    return createHash('sha256').update(normalizeReminderScriptOutput(output)).digest('hex');
}

export function decideReminderWake(
    state: ReminderWakeState,
    script: { exitCode: number; output: string; timedOut: boolean }
) {
    const isFailure = script.timedOut || script.exitCode !== 0;

    if (isFailure) {
        const consecutiveFailures = state.consecutiveFailures + 1;
        if (state.failAfter === null) {
            return {
                failureStreak: null,
                nextState: {
                    consecutiveFailures,
                    failureStreakWoken: false,
                    lastWakeOutputHash: state.lastWakeOutputHash,
                },
                outcome: 'woke',
                wake: true,
            } satisfies ReminderWakeDecision;
        }
        const wake = !state.failureStreakWoken && consecutiveFailures >= state.failAfter;
        return {
            failureStreak: null,
            nextState: {
                consecutiveFailures,
                failureStreakWoken: wake || state.failureStreakWoken,
                lastWakeOutputHash: state.lastWakeOutputHash,
            },
            outcome: wake ? 'woke' : 'failed',
            wake,
        } satisfies ReminderWakeDecision;
    }

    if (state.failureStreakWoken) {
        return {
            failureStreak: state.consecutiveFailures,
            nextState: {
                consecutiveFailures: 0,
                failureStreakWoken: false,
                lastWakeOutputHash: state.lastWakeOutputHash,
            },
            outcome: 'recovered',
            wake: true,
        } satisfies ReminderWakeDecision;
    }

    const hadOutput = normalizeReminderScriptOutput(script.output).length > 0;
    if (!hadOutput) {
        return {
            failureStreak: null,
            nextState: {
                consecutiveFailures: 0,
                failureStreakWoken: false,
                lastWakeOutputHash: state.lastWakeOutputHash,
            },
            outcome: 'quiet',
            wake: false,
        } satisfies ReminderWakeDecision;
    }

    if (state.wakeOnChange) {
        const hash = hashReminderScriptOutput(script.output);
        if (hash === state.lastWakeOutputHash) {
            return {
                failureStreak: null,
                nextState: {
                    consecutiveFailures: 0,
                    failureStreakWoken: false,
                    lastWakeOutputHash: state.lastWakeOutputHash,
                },
                outcome: 'unchanged',
                wake: false,
            } satisfies ReminderWakeDecision;
        }
        return {
            failureStreak: null,
            nextState: {
                consecutiveFailures: 0,
                failureStreakWoken: false,
                lastWakeOutputHash: hash,
            },
            outcome: 'woke',
            wake: true,
        } satisfies ReminderWakeDecision;
    }

    return {
        failureStreak: null,
        nextState: {
            consecutiveFailures: 0,
            failureStreakWoken: false,
            lastWakeOutputHash: state.lastWakeOutputHash,
        },
        outcome: 'woke',
        wake: true,
    } satisfies ReminderWakeDecision;
}
