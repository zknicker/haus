import type { WatchEnd } from '@earendil-works/chord/watch';
import type { RunFailure, RunFailureReason } from '@earendil-works/pi-durable';
import type { TurnEvent } from '../turn/turn-event.ts';

export function runFailureEvent(failure: RunFailure) {
    const detail = failure.detail ?? failure.reason;
    const event: TurnEvent =
        failureSource(failure.reason) === 'model' && accessFailure.test(detail)
            ? { category: 'access', severity: 'error', title: detail, type: 'session-failure' }
            : { error: new PiRunFailedError(failure), type: 'error' };
    return event;
}

function failureSource(reason: RunFailureReason) {
    switch (reason) {
        case 'model_error':
            return 'model';
        case 'aborted':
        case 'faulted':
        case 'interrupted':
        case 'no_model':
        case 'nothing_to_answer':
        case 'orphaned':
        case 'reset':
        case 'restart_limit':
        case 'turn_limit':
            return 'run';
        default: {
            const unhandled: never = reason;
            throw new Error(`Unhandled Pi run failure ${String(unhandled)}.`);
        }
    }
}

export class PiRunFailedError extends Error {
    readonly reason: RunFailure['reason'];

    constructor(failure: RunFailure) {
        super(
            `The Pi run ended without an answer (${failure.reason})${failure.detail ? `: ${failure.detail}` : '.'}`
        );
        this.name = 'PiRunFailedError';
        this.reason = failure.reason;
    }
}

export class PiSessionEndedError extends Error {
    constructor(end: WatchEnd) {
        const cause = 'error' in end ? end.error : undefined;
        super(`The Pi session ended before the turn finished (${end.kind}).`, { cause });
        this.name = 'PiSessionEndedError';
    }
}

const accessFailure =
    /\b(?:401|403)\b|unauthori[sz]ed|forbidden|invalid api key|not signed in|login|oauth|not configured/iu;
