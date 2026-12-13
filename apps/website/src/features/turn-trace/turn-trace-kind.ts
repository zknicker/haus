import type { TurnTraceStep } from './turn-trace-step-types.ts';
import type { TurnTraceStatus, TurnTraceToolKind } from './turn-trace-tool-model.ts';

export type TraceKind =
    | 'file'
    | 'haus'
    | 'media'
    | 'shell'
    | 'subagent'
    | 'thinking'
    | 'tool'
    | 'web';

export function traceStepKind(step: TurnTraceStep) {
    switch (step.kind) {
        case 'event':
            return null;
        case 'haus':
            return 'haus' satisfies TraceKind | null;
        case 'reasoning':
        case 'thought':
            return 'thinking' satisfies TraceKind | null;
        case 'subagent':
            return 'subagent' satisfies TraceKind | null;
        case 'fold':
            return traceToolKind(step.toolKind);
        case 'call':
            return (
                isQuietCall(step.tool.isBookkeeping, step.status)
                    ? 'haus'
                    : traceToolKind(step.tool.kind)
            ) satisfies TraceKind | null;
        default:
            return null;
    }
}

export function isQuietCall(isBookkeeping: boolean, status: TurnTraceStatus) {
    return isBookkeeping && (status === 'completed' || status === 'running');
}

export function traceToolKind(kind: TurnTraceToolKind) {
    return toolKinds[kind];
}

const toolKinds: Record<TurnTraceToolKind, TraceKind> = {
    compaction: 'haus',
    'file-change': 'file',
    'file-edit': 'file',
    'file-read': 'file',
    'file-write': 'file',
    generic: 'tool',
    image: 'media',
    mcp: 'tool',
    message: 'haus',
    search: 'file',
    shell: 'shell',
    subagent: 'subagent',
    web: 'web',
};

export const traceKindText: Record<TraceKind, string> = {
    file: 'text-trace-file',
    haus: 'text-muted',
    media: 'text-trace-media',
    shell: 'text-trace-shell',
    subagent: 'text-trace-subagent',
    thinking: 'text-trace-thinking',
    tool: 'text-trace-tool',
    web: 'text-trace-web',
};

export const traceKindFill: Record<TraceKind, string> = {
    file: 'bg-trace-file',
    haus: 'bg-trace-quiet',
    media: 'bg-trace-media',
    shell: 'bg-trace-shell',
    subagent: 'bg-trace-subagent',
    thinking: 'bg-trace-thinking',
    tool: 'bg-trace-tool',
    web: 'bg-trace-web',
};
