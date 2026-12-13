import type { AgentResetCommand, ServerDeleteCommand } from './agent-commands.ts';

export function parseResetCommand(frame: unknown) {
    if (
        !isRecord(frame) ||
        frame.type !== 'agent-reset' ||
        typeof frame.agentId !== 'string' ||
        frame.agentId.length === 0 ||
        !['full', 'session'].includes(frame.kind as string) ||
        typeof frame.sessionGeneration !== 'number' ||
        !Number.isInteger(frame.sessionGeneration) ||
        frame.sessionGeneration < 1
    ) {
        return null;
    }
    return {
        agentId: frame.agentId,
        kind: frame.kind as 'full' | 'session',
        sessionGeneration: frame.sessionGeneration,
        type: 'agent-reset',
    } satisfies AgentResetCommand | null;
}

export function parseServerDeleteCommand(frame: unknown) {
    return (
        isRecord(frame) && frame.type === 'server-delete' && Object.keys(frame).length === 1
            ? { type: 'server-delete' }
            : null
    ) satisfies ServerDeleteCommand | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}
