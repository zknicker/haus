import type { AgentExecutionJournalFailure } from '@haus/api';
import { readRecord, readString } from './turn-trace-values.ts';

export interface TurnTraceError {
    readonly exitCode: number | null;
    readonly message: string;
}

export function readFailure(
    failure: AgentExecutionJournalFailure | undefined,
    error: unknown
): TurnTraceError {
    if (failure) {
        return { exitCode: failure.exitCode ?? null, message: failure.message };
    }
    return readTraceError(error) ?? { exitCode: null, message: 'The call failed.' };
}

const toolUseErrorWrapper = /^<tool_use_error>([\s\S]*?)(?:<\/tool_use_error>)?$/u;
const stackFrame = /^\s+at\s/u;

export function readTraceError(value: unknown): TurnTraceError | null {
    if (value === undefined || value === null) {
        return null;
    }
    if (typeof value === 'string') {
        const message = cleanMessage(value);
        return message ? { exitCode: null, message } : null;
    }
    const record = readRecord(value);
    if (!record) {
        return { exitCode: null, message: String(value) };
    }
    const exitCode = readExitCode(record.exitCode ?? record.exit_code);
    const text =
        readString(record.message) ??
        readString(record.formatted_output) ??
        readString(record.stderr) ??
        readString(record.output) ??
        readString(record.error);
    if (text) {
        return { exitCode, message: cleanMessage(text) || text };
    }
    if (exitCode !== null) {
        return { exitCode, message: `Exited with code ${exitCode}` };
    }
    return { exitCode: null, message: JSON.stringify(value) };
}

function cleanMessage(raw: string): string {
    const unwrapped = toolUseErrorWrapper.exec(raw.trim())?.[1] ?? raw;
    const lines = unwrapped.trim().split('\n');
    const firstFrame = lines.findIndex((line) => stackFrame.test(line));
    const message = (firstFrame === -1 ? lines : lines.slice(0, firstFrame)).join('\n').trim();
    return message.replace(/^(?:Error:\s*)+/u, '').trim();
}

function readExitCode(value: unknown): number | null {
    return typeof value === 'number' && Number.isInteger(value) ? value : null;
}
