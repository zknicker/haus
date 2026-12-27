import {
    type DevServer,
    type DevServersReport,
    type DevServerStopResult,
    type InvocationBytes,
    type InvocationOperation,
    type InvocationOutput,
    type InvokeAccepted,
    type InvokeResult,
    type InvokeStarted,
    invocationInlineBytesMax,
    type MachineInvocationOutcome,
    type ProcessExitFrame,
    type RepoCheckoutFound,
    type ScreenRefusal,
    type TaskCheckoutsReport,
} from '@haus/api';
import type { ProcessRegistry } from './processes/process-registry.ts';

export type StopReason = 'cancel' | 'timeout';

export interface InvocationPayloads {
    fetch: (bytes: InvocationBytes, signal: AbortSignal) => Promise<Uint8Array>;
    store: (bytes: Uint8Array, mediaType: string, signal: AbortSignal) => Promise<InvocationOutput>;
}

export interface OperationContext {
    agentId: string;
    cwd: string;
    env: NodeJS.ProcessEnv;
    invocationId: string;
    logPath: string;
    payloads: InvocationPayloads;
    processes: ProcessRegistry;
    releaseSlot: () => void;
    runId: string;
    sessionGeneration: number;
    signal: AbortSignal;
    startRepo: string | null;
    timeoutMs: number;
}

export interface OperationResult {
    exitCode?: number;
    logPath?: string;
    outcome: Exclude<MachineInvocationOutcome, 'unknown'>;
    output: InvocationOutput;
    refusal?: ScreenRefusal;
    repoClone?: RepoCheckoutFound;
    truncated: boolean;
}

export type OperationRunner<Kind extends InvocationOperation['kind']> = (
    operation: Extract<InvocationOperation, { kind: Kind }>,
    context: OperationContext
) => Promise<OperationResult>;

export type OperationRunners = { [Kind in InvocationOperation['kind']]: OperationRunner<Kind> };

export interface InvocationHandlerInput {
    agentsRoot: string;
    invocationLimit?: number;
    lookEveryMs?: number;
    processLimit?: number;
    payloadsFor: (invocationId: string) => InvocationPayloads;
    releaseBrowser?: (agentId: string) => Promise<void>;
    releaseWorktrees?: (agentId: string, generation: number) => Promise<readonly string[]>;
    runners: OperationRunners;
    send: (
        frame:
            | DevServersReport
            | DevServerStopResult
            | InvokeAccepted
            | InvokeResult
            | InvokeStarted
            | ProcessExitFrame
            | TaskCheckoutsReport
    ) => boolean;
    stopSetups?: (agentId: string, through?: number) => Promise<void>;
}

export interface InvocationHandler {
    connected: () => Promise<void>;
    disconnected: () => void;
    fence: (agentId: string) => Promise<void>;
    ownsDevServer: (server: DevServer) => Promise<boolean>;
    receive: (frame: unknown) => boolean;
    settled: () => Promise<void>;
}

export class PayloadTooLargeError extends Error {
    constructor(readonly sizeBytes: number) {
        super(`Payload of ${sizeBytes} bytes does not fit in a frame.`);
    }
}

export const inlinePayloads: InvocationPayloads = {
    fetch: async (bytes) => {
        if (bytes.kind !== 'inline') {
            throw new Error('This Computer cannot download invocation payloads.');
        }
        return Buffer.from(bytes.base64, 'base64');
    },
    store: async (bytes, mediaType) => {
        if (bytes.byteLength > invocationInlineBytesMax) {
            throw new PayloadTooLargeError(bytes.byteLength);
        }
        return { base64: Buffer.from(bytes).toString('base64'), kind: 'inline', mediaType };
    },
};

export function textResult(
    outcome: OperationResult['outcome'],
    text: string,
    extra: Pick<OperationResult, 'exitCode' | 'logPath' | 'truncated'> = { truncated: false }
) {
    return { ...extra, outcome, output: { kind: 'text' as const, text } };
}

export function stoppedOutcome(signal: AbortSignal) {
    if (!signal.aborted) {
        return null;
    }
    return signal.reason === 'timeout' ? ('timed-out' as const) : ('cancelled' as const);
}
