import type { createRunThoughts } from '../thoughts/run-thoughts.ts';
import type { createRunActivity } from './run-activity.ts';
import {
    addTokenUsage,
    compactionToolName,
    isFatalTurnEvent,
    type RuntimeTokenUsage,
    type TurnEvent,
} from './turn-event.ts';
import { SessionFailureError } from './turn-failure.ts';
import type { ToolGate } from './turn-notices.ts';

export interface NoProgressWatch {
    readonly checkEveryMs: number;
    readonly deadlineMs: number;
    readonly onNoProgress: () => void;
}

export interface TurnObservation {
    readonly aborted: boolean;
    readonly compacted: boolean;
    readonly contextTokens: number | null;
    readonly failure: unknown;
    readonly tokenUsage: RuntimeTokenUsage | null;
}

export async function observeTurn(
    events: AsyncIterable<TurnEvent>,
    input: {
        activity: ReturnType<typeof createRunActivity>;
        gate: ToolGate;
        noProgress?: NoProgressWatch;
        thoughts: ReturnType<typeof createRunThoughts>;
    }
) {
    let aborted = false;
    let compacted = false;
    let contextTokens: number | null = null;
    let failure: unknown = null;
    let finalUsage: RuntimeTokenUsage | null = null;
    let stepUsage: RuntimeTokenUsage | null = null;
    let lastEventAt = Date.now();
    const stopWatch = watchNoProgress(input.noProgress, () => lastEventAt);
    try {
        for await (const event of events) {
            lastEventAt = Date.now();
            input.activity.observe(event);
            input.thoughts.observe(event);
            switch (event.type) {
                case 'tool-call':
                    input.gate.toolCallStarted(event.toolCallId);
                    break;
                case 'tool-result':
                    compacted ||= event.toolName === compactionToolName;
                    input.gate.toolCallSettled(event.toolCallId);
                    break;
                case 'tool-error':
                    input.gate.toolCallSettled(event.toolCallId);
                    break;
                case 'step-finish':
                    contextTokens = event.contextTokens ?? contextTokens;
                    stepUsage = addTokenUsage(stepUsage, event.usage);
                    break;
                case 'turn-finish':
                    finalUsage = event.usage;
                    break;
                case 'session-failure':
                    if (isFatalTurnEvent(event)) {
                        failure ??= new SessionFailureError(event);
                    }
                    break;
                case 'error':
                    failure ??= event.error;
                    break;
                case 'abort':
                    aborted = true;
                    break;
                default:
                    break;
            }
        }
    } catch (error) {
        failure ??= error;
    } finally {
        stopWatch();
    }
    const observation: TurnObservation = {
        aborted: aborted && failure === null,
        compacted,
        contextTokens,
        failure,
        tokenUsage: finalUsage ?? stepUsage,
    };
    return observation;
}

function watchNoProgress(watch: NoProgressWatch | undefined, lastEventAt: () => number) {
    if (!watch) {
        return () => undefined;
    }
    const timer = setInterval(() => {
        if (Date.now() - lastEventAt() >= watch.deadlineMs) {
            clearInterval(timer);
            watch.onNoProgress();
        }
    }, watch.checkEveryMs);
    timer.unref();
    return () => clearInterval(timer);
}
