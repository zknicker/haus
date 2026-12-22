import { runnerUnsentWrite } from '@haus/agent-prompt';
import {
    type DispatchKey,
    dispatchIdOf,
    type InvocationOperation,
    type InvocationRequestFrame,
    type InvocationResultFrame,
    type InvocationStartedFrame,
    invocationGraceMs,
    invocationOutcomeNotices,
    invocationQueueBoundMs,
    invocationRunnerMarginMs,
    invocationTimeoutMs,
} from '@haus/api';
import type { RunDispatches } from '../dispatch/dispatch-id.ts';
import type { RunAuthority, RunnerLink } from '../run-context.ts';
import type { InvocationClock } from './invocation-clock.ts';
import { fileWriteBytes, inlineInvocationPayload } from './invocation-payload.ts';

export type InvocationClient = ReturnType<typeof createInvocationClient>;

export interface InvocationAnswer {
    readonly frame: InvocationResultFrame;
    readonly timeoutNote: string | null;
    readonly timeoutMs: number;
}

export interface InvokeOptions {
    readonly computer?: string;
    readonly requestedTimeoutMs?: number;
    readonly signal: AbortSignal;
}

interface OpenInvocation {
    answered: boolean;
    deadline: { cancel(): void };
    expire(): void;
    halted: boolean;
    readonly key: DispatchKey;
    readonly reading: AbortController;
    readonly request: InvocationRequestFrame;
    settle(frame: InvocationResultFrame): void;
    readonly timeoutMs: number;
}

export function createInvocationClient(input: {
    agentId: string;
    authority: RunAuthority;
    clock: InvocationClock;
    dispatches: RunDispatches;
    link: RunnerLink;
    sessionGeneration: number;
}) {
    const open = new Map<string, OpenInvocation>();
    const awaitResult = (pending: OpenInvocation) => {
        pending.deadline.cancel();
        pending.deadline = schedule(pending, pending.timeoutMs + invocationGraceMs);
    };
    const halt = (pending: OpenInvocation) => {
        pending.halted = true;
        if (!pending.answered) {
            awaitResult(pending);
            input.link.send({ ...pending.key, agentId: input.agentId, type: 'invocation-cancel' });
        }
        pending.reading.abort();
    };
    const schedule = (pending: OpenInvocation, delayMs: number) =>
        input.clock.schedule(() => pending.expire(), delayMs + invocationRunnerMarginMs);
    const unknown = (key: DispatchKey) => {
        const frame: InvocationResultFrame = {
            ...key,
            agentId: input.agentId,
            outcome: 'unknown',
            output: { kind: 'text', text: invocationOutcomeNotices.unknown },
            truncated: false,
            type: 'invocation-result',
        };
        return frame;
    };
    const dispatch = async (
        toolCallId: string,
        kind: InvocationOperation['kind'],
        prepare: (key: DispatchKey, signal: AbortSignal) => Promise<InvocationOperation>,
        options: InvokeOptions
    ) => {
        const { timeoutMs, timeoutNote } = clampTimeout(options.requestedTimeoutMs);
        options.signal.throwIfAborted();
        const key = await input.dispatches.open(toolCallId, 'invocation');
        const prepared = await prepareOperation(key, prepare, options.signal, timeoutMs);
        if (prepared.kind === 'unsent') {
            const frame: InvocationResultFrame = {
                ...key,
                agentId: input.agentId,
                outcome: prepared.outcome,
                output: { kind: 'text', text: prepared.text },
                truncated: false,
                type: 'invocation-result',
            };
            await input.dispatches.finish(key, frame.outcome);
            return { frame, timeoutMs, timeoutNote } satisfies InvocationAnswer;
        }
        const { operation } = prepared;
        const id = dispatchIdOf(key);
        const onAbort = () => {
            const pending = open.get(id);
            if (pending) {
                halt(pending);
            }
        };
        const frame = await new Promise<InvocationResultFrame>((resolve) => {
            const pending: OpenInvocation = {
                answered: false,
                deadline: { cancel: () => undefined },
                expire: () => {
                    pending.reading.abort();
                    if (!pending.answered) {
                        open.delete(id);
                        resolve(unknown(key));
                    }
                },
                halted: false,
                key,
                reading: new AbortController(),
                request: {
                    ...key,
                    agentId: input.agentId,
                    ...(options.computer === undefined ? {} : { computer: options.computer }),
                    operation,
                    sessionGeneration: input.sessionGeneration,
                    timeoutMs,
                    type: 'invocation-request',
                },
                settle: (answer) => {
                    pending.answered = true;
                    void inlineInvocationPayload(
                        input.authority,
                        answer,
                        pending.reading.signal
                    ).then((read) => {
                        pending.deadline.cancel();
                        open.delete(id);
                        resolve(read);
                    });
                },
                timeoutMs,
            };
            pending.deadline = schedule(pending, invocationQueueBoundMs);
            open.set(id, pending);
            options.signal.addEventListener('abort', onAbort, { once: true });
            input.link.send(pending.request);
        });
        options.signal.removeEventListener('abort', onAbort);
        await input.dispatches.finish(key, frame.outcome);
        return { frame, timeoutMs, timeoutNote } satisfies InvocationAnswer;
    };
    return {
        invoke(toolCallId: string, operation: InvocationOperation, options: InvokeOptions) {
            return dispatch(toolCallId, operation.kind, async () => operation, options);
        },
        writeFile(
            toolCallId: string,
            file: { bytes: Uint8Array; mode: number; path: string },
            options: { computer?: string; signal: AbortSignal }
        ) {
            return dispatch(
                toolCallId,
                'file-write',
                async (key, signal) => ({
                    bytes: await fileWriteBytes(input.authority, key, file.bytes, signal),
                    kind: 'file-write',
                    mode: file.mode,
                    path: file.path,
                }),
                options
            );
        },
        receive(frame: InvocationResultFrame) {
            const pending = open.get(dispatchIdOf(frame));
            if (!pending || pending.answered) {
                return false;
            }
            pending.settle(frame);
            return true;
        },
        started(frame: InvocationStartedFrame) {
            const pending = open.get(dispatchIdOf(frame));
            if (pending && !pending.answered) {
                awaitResult(pending);
            }
        },
        cancelOpen() {
            for (const pending of open.values()) {
                halt(pending);
            }
        },
        requestOpenAgain() {
            for (const pending of open.values()) {
                if (!(pending.answered || pending.halted)) {
                    input.link.send(pending.request);
                }
            }
        },
    };
}

async function prepareOperation(
    key: DispatchKey,
    prepare: (key: DispatchKey, signal: AbortSignal) => Promise<InvocationOperation>,
    signal: AbortSignal,
    timeoutMs: number
) {
    try {
        const operation = await prepare(
            key,
            AbortSignal.any([signal, AbortSignal.timeout(timeoutMs)])
        );
        return { kind: 'ready' as const, operation };
    } catch (error) {
        if (signal.aborted) {
            return {
                kind: 'unsent' as const,
                outcome: 'cancelled' as const,
                text: runnerUnsentWrite.cancelled,
            };
        }
        const reason = error instanceof Error ? error.message : String(error);
        return {
            kind: 'unsent' as const,
            outcome: 'failed' as const,
            text: runnerUnsentWrite.failed(reason),
        };
    }
}

function clampTimeout(requestedMs: number | undefined) {
    const limits = invocationTimeoutMs;
    if (requestedMs === undefined) {
        return { timeoutMs: limits.default, timeoutNote: null };
    }
    if (requestedMs > limits.max) {
        return {
            timeoutMs: limits.max,
            timeoutNote: `The timeout was clamped to the ${limits.max / 1000} s maximum.`,
        };
    }
    return { timeoutMs: Math.max(1, Math.round(requestedMs)), timeoutNote: null };
}
