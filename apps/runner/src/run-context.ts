import type {
    AgentNoticeCommand,
    AgentReasoningEffort,
    AgentStartCommand,
    InvocationOutcome,
    RunnerUpFrame,
    RunnerRuntimeSettingsFrame,
} from '@haus/api';
import type { TurnTrace } from './turn/turn-trace.ts';

export interface RunAuthority {
    readonly agentId: string;
    readonly runCredential: string;
    readonly runId: string;
    readonly serverUrl: string;
    readonly traceparent?: string;
}

export interface BashToolInput {
    readonly background?: boolean;
    readonly command: string;
    readonly computer?: string;
    readonly description?: string;
    readonly timeout?: number;
}

export interface BrowserToolInput {
    readonly args: readonly string[];
    readonly computer?: string;
}

export interface DesktopToolInput {
    readonly args: readonly string[];
    readonly computer?: string;
}

export interface EditToolInput {
    readonly command: 'view' | 'create' | 'str_replace' | 'insert';
    readonly computer?: string;
    readonly file_text?: string;
    readonly insert_line?: number;
    readonly new_str?: string;
    readonly old_str?: string;
    readonly path: string;
    readonly view_range?: readonly [number, number];
}

export interface ExecuteToolInput {
    readonly code: string;
}

export interface ShellToolInput {
    readonly background?: boolean;
    readonly command: readonly string[];
    readonly computer?: string;
    readonly timeout_ms?: number;
    readonly workdir?: string;
}

export interface ApplyPatchToolInput {
    readonly computer?: string;
    readonly input: string;
}

export interface ProcessReadToolInput {
    readonly afterSeq: number;
    readonly computer?: string;
    readonly processId: string;
}

export interface ProcessKillToolInput {
    readonly computer?: string;
    readonly processId: string;
}

export interface SubagentToolInput {
    readonly description: string;
    readonly prompt: string;
}

export interface ViewImageToolInput {
    readonly computer?: string;
    readonly path: string;
}

export type ToolResultContent =
    | { readonly text: string; readonly type: 'text' }
    | { readonly data: string; readonly mimeType: string; readonly type: 'image' };

export interface ToolOutcome {
    readonly content: readonly ToolResultContent[];
    readonly invocation?: InvocationOutcome;
    readonly isError: boolean;
}

export interface RunTools {
    applyPatch(
        toolCallId: string,
        input: ApplyPatchToolInput,
        signal: AbortSignal
    ): Promise<ToolOutcome>;
    bash(toolCallId: string, input: BashToolInput, signal: AbortSignal): Promise<ToolOutcome>;
    browser(toolCallId: string, input: BrowserToolInput, signal: AbortSignal): Promise<ToolOutcome>;
    desktop(toolCallId: string, input: DesktopToolInput, signal: AbortSignal): Promise<ToolOutcome>;
    edit(toolCallId: string, input: EditToolInput, signal: AbortSignal): Promise<ToolOutcome>;
    execute(toolCallId: string, input: ExecuteToolInput, signal: AbortSignal): Promise<ToolOutcome>;
    processKill(
        toolCallId: string,
        input: ProcessKillToolInput,
        signal: AbortSignal
    ): Promise<ToolOutcome>;
    processRead(
        toolCallId: string,
        input: ProcessReadToolInput,
        signal: AbortSignal
    ): Promise<ToolOutcome>;
    postText(
        textId: string,
        message: { target: string; text: string },
        signal: AbortSignal
    ): Promise<void>;
    settle(): Promise<RunVisibility>;
    shell(toolCallId: string, input: ShellToolInput, signal: AbortSignal): Promise<ToolOutcome>;
    subagent(
        toolCallId: string,
        input: SubagentToolInput,
        signal: AbortSignal
    ): Promise<ToolOutcome>;
    viewImage(
        toolCallId: string,
        input: ViewImageToolInput,
        signal: AbortSignal
    ): Promise<ToolOutcome>;
}

export interface CommittedSend {
    readonly atMs: number;
    readonly chatId: string | null;
    readonly done: boolean;
}

export interface RunVisibility {
    readonly sendCount: number;
    readonly sends: readonly CommittedSend[];
    readonly servedAutomationIds: readonly string[];
    readonly visibleMessages: readonly { chatId: string; id: string; sequence: number }[];
}

export interface RunnerLink {
    send(frame: RunnerUpFrame): void;
}

export interface RunStart {
    readonly authority: RunAuthority;
    readonly modelConnectionId: string | null;
    readonly reasoningEffort: AgentReasoningEffort;
    readonly serverId: string;
    readonly sessionResetKind: 'full' | 'session';
    readonly start: AgentStartCommand;
    readonly tools: RunTools;
    readonly trace: TurnTrace;
}

export interface TurnHost {
    start(input: RunStart): Promise<void>;
    notice(notice: AgentNoticeCommand): Promise<void>;
    stop(agentId: string, runId: string): Promise<void>;
    resetAgent(agentId: string, reset: AgentReset): Promise<void>;
    runtimeSettings(settings: RunnerRuntimeSettingsFrame): void;
}

export type AgentReset =
    | { readonly scope: 'restart' }
    | { readonly scope: 'retire' }
    | { readonly scope: 'archive' | 'full' | 'session'; readonly sessionGeneration: number };
