import type {
    ExecutionJournalDocument,
    ExecutionJournalStatus,
    ExecutionJournalSubagentPatch,
} from '@haus/api';
import type { JournalRecord } from './execution-journal-records.ts';

export interface ExecutionJournalSink {
    written(records: readonly JournalRecord[], document: ExecutionJournalDocument): void;
}

export interface ComputerExecutionJournal {
    appendReasoning(input: { id: string; text: string }): void;
    finish(status: Exclude<ExecutionJournalStatus, 'running'>, error?: unknown): Promise<void>;
    finishPending(
        status: Exclude<ExecutionJournalStatus, 'completed' | 'running'>,
        reason: 'stream_abort' | 'stream_error',
        error?: unknown
    ): Promise<void>;
    flushReasoning(): Promise<void>;
    readonly path: string;
    recordReasoningEnd(input: { id: string; occurredAt?: string }): Promise<void>;
    recordReasoningStart(input: { id: string; occurredAt?: string }): void;
    recordSubagent(input: {
        occurredAt?: string;
        patch: ExecutionJournalSubagentPatch;
        toolCallId: string;
    }): Promise<void>;
    recordToolCall(input: {
        input?: unknown;
        nativeName?: string;
        occurredAt?: string;
        parentToolCallId?: string;
        toolCallId: string;
        toolName: string;
    }): Promise<void>;
    recordToolResult(input: {
        isError: boolean;
        nativeName?: string;
        occurredAt?: string;
        output?: unknown;
        preliminary: boolean;
        toolCallId: string;
        toolName: string;
    }): Promise<void>;
    snapshot(): ExecutionJournalDocument;
}
