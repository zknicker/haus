import type {
    AgentReasoningEffort,
    ModelProvider,
    RunnerModelConnection,
    RunnerSessionPolicy,
} from '@haus/api';
import type { RunTools } from '../run-context.ts';
import type { CarriedHistory } from './carried-history.ts';
import type { HarnessContext } from './context-snapshot.ts';
import type { TurnEvent } from './turn-event.ts';

export const harnessIds = [
    'claude-agent-sdk',
    'codex-app-server',
    'antigravity',
    'pi-durable',
] as const;

export type HarnessId = (typeof harnessIds)[number];

const harnessByProvider: Partial<Record<ModelProvider, HarnessId>> = {
    chatgpt: 'codex-app-server',
    gemini: 'antigravity',
};

export function harnessFor(session: {
    readonly modelId: string;
    readonly provider: ModelProvider;
}) {
    const harness: HarnessId = session.modelId.startsWith('claude-')
        ? 'claude-agent-sdk'
        : (harnessByProvider[session.provider] ?? 'pi-durable');
    return harness;
}

export interface RuntimeLaunch {
    readonly agentDir: string;
    readonly agentId: string;
    readonly connection: RunnerModelConnection;
    readonly harness: HarnessId;
    readonly instructions: string;
    readonly modelId: string;
    readonly parent?: { readonly agentId: string; readonly kind: RunnerSessionPolicy['kind'] };
    readonly policy?: RunnerSessionPolicy;
    readonly reasoningEffort: AgentReasoningEffort;
    readonly runId: string;
    readonly runtimeId?: string;
    readonly sessionGeneration: number;
    readonly skillListing: string;
    readonly tools: RunTools;
}

export type RuntimeDriverFactory = (launch: RuntimeLaunch) => RuntimeDriver;

export interface RuntimeDriver {
    bootstrapFingerprint(signal?: AbortSignal): Promise<string>;
    readonly harness: HarnessId;
    openSession(options: OpenSessionOptions): Promise<RuntimeSession>;
}

export interface OpenSessionOptions {
    readonly history?: CarriedHistory;
    readonly onCompactionWait?: () => void;
    readonly onSlotWait?: (waitedMs: number) => void;
    readonly resumeFrom: string | undefined;
    readonly sessionId: string;
    readonly signal?: AbortSignal;
}

export interface StandingContext {
    readonly changes: string;
    readonly current: {
        readonly memory: string | null;
        readonly missesRules?: boolean;
        readonly rules: string | null;
    };
}

export interface TurnRequest {
    readonly context?: StandingContext;
    readonly prompt: string;
    readonly signal: AbortSignal;
}

export function turnText({ context, prompt }: Pick<TurnRequest, 'context' | 'prompt'>) {
    return context?.changes ? `${context.changes}\n\n${prompt}` : prompt;
}

export interface RuntimeSession {
    contextUsage(): Promise<HarnessContext | null>;
    destroy(): Promise<void>;
    detach(): Promise<string>;
    readonly isResume: boolean;
    readonly isStored: boolean;
    readonly sessionId: string;
    startTurn(options: TurnRequest): Promise<RuntimeTurn>;
    steer(text: string): Promise<SteerResult>;
    readonly steersDuringCalls?: true;
    stop(): Promise<string>;
}

export interface RuntimeTurn {
    readonly events: AsyncIterable<TurnEvent>;
    settle(): Promise<void>;
    unconsumedSteers(): readonly string[];
}

export type SteerResult =
    | { readonly delivered: true }
    | { readonly delivered: false; readonly reason: 'idle' }
    | { readonly delivered: false; readonly error: unknown; readonly reason: 'failed' };
