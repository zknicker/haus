import {
    applyExecutionJournalMutation,
    EXECUTION_JOURNAL_REASONING_MAX_CHARS,
    type ExecutionJournalDocument,
    type ExecutionJournalMutation,
    type ExecutionJournalStatus,
    type ExecutionJournalSubagentPatch,
    findExecutionJournalReasoning,
} from '@haus/api';
import {
    appendExecutionJournalRecords,
    writeExecutionJournalSnapshot,
} from './execution-journal-store.ts';
import type { ComputerExecutionJournal, ExecutionJournalSink } from './execution-journal-types.ts';
import { journalValue } from './execution-journal-values.ts';

export class FileExecutionJournal implements ComputerExecutionJournal {
    private writeChain = Promise.resolve();
    private pending: ExecutionJournalMutation[] = [];

    constructor(
        readonly path: string,
        private readonly document: ExecutionJournalDocument,
        private readonly now: () => Date,
        private readonly sink?: ExecutionJournalSink
    ) {}

    async recordToolCall(input: {
        input?: unknown;
        nativeName?: string;
        occurredAt?: string;
        parentToolCallId?: string;
        toolCallId: string;
        toolName: string;
    }): Promise<void> {
        if (!(input.toolCallId && input.toolName)) {
            return;
        }
        this.push({
            input: input.input === undefined ? undefined : journalValue(input.input),
            nativeName: input.nativeName,
            occurredAt: input.occurredAt ?? this.now().toISOString(),
            ...(input.parentToolCallId ? { parentToolCallId: input.parentToolCallId } : {}),
            toolCallId: input.toolCallId,
            toolName: input.toolName,
            type: 'tool-call',
        });
        await this.flush();
    }

    async recordToolResult(input: {
        isError: boolean;
        nativeName?: string;
        occurredAt?: string;
        output?: unknown;
        preliminary: boolean;
        toolCallId: string;
        toolName: string;
    }): Promise<void> {
        if (!(input.toolCallId && input.toolName)) {
            return;
        }
        this.push({
            isError: input.isError,
            nativeName: input.nativeName,
            occurredAt: input.occurredAt ?? this.now().toISOString(),
            output: journalValue(input.output),
            preliminary: input.preliminary,
            toolCallId: input.toolCallId,
            toolName: input.toolName,
            type: 'tool-result',
        });
        await this.flush();
    }

    async recordSubagent(input: {
        occurredAt?: string;
        patch: ExecutionJournalSubagentPatch;
        toolCallId: string;
    }): Promise<void> {
        this.push({
            occurredAt: input.occurredAt ?? this.now().toISOString(),
            patch: input.patch,
            toolCallId: input.toolCallId,
            type: 'subagent',
        });
        await this.flush();
    }

    recordReasoningStart(input: { id: string; occurredAt?: string }): void {
        if (!input.id) {
            return;
        }
        this.push({
            id: input.id,
            startedAt: input.occurredAt ?? this.now().toISOString(),
            type: 'reasoning-start',
        });
    }

    appendReasoning(input: { id: string; text: string }): void {
        if (!(input.id && input.text)) {
            return;
        }
        const block =
            findExecutionJournalReasoning(this.document, input.id) ?? this.openReasoning(input.id);
        if (!block) {
            return;
        }
        const room = EXECUTION_JOURNAL_REASONING_MAX_CHARS - block.text.length;
        this.push({
            id: input.id,
            text: room > 0 ? input.text.slice(0, room) : '',
            truncated: input.text.length > room ? true : undefined,
            type: 'reasoning-append',
        });
    }

    async recordReasoningEnd(input: { id: string; occurredAt?: string }): Promise<void> {
        this.push({
            endedAt: input.occurredAt ?? this.now().toISOString(),
            id: input.id,
            type: 'reasoning-end',
        });
        await this.flush();
    }

    async flushReasoning(): Promise<void> {
        await this.flush();
    }

    async finishPending(
        status: Exclude<ExecutionJournalStatus, 'completed' | 'running'>,
        reason: 'stream_abort' | 'stream_error',
        error?: unknown
    ): Promise<void> {
        this.push({
            at: this.now().toISOString(),
            error:
                status === 'failed' ? journalValue(error ?? { code: 'stream_failed' }) : undefined,
            reason,
            status,
            type: 'interrupt',
        });
        await this.flush();
    }

    async finish(status: Exclude<ExecutionJournalStatus, 'running'>, error?: unknown) {
        this.push({
            at: this.now().toISOString(),
            error: error === undefined ? undefined : journalValue(error),
            status,
            type: 'finish',
        });
        await this.flush();
        await this.writeSnapshot();
    }

    snapshot(): ExecutionJournalDocument {
        return structuredClone(this.document);
    }

    private push(record: ExecutionJournalMutation): void {
        if (!applyExecutionJournalMutation(this.document, record)) {
            return;
        }
        const last = this.pending.at(-1);
        if (
            record.type === 'reasoning-append' &&
            last?.type === 'reasoning-append' &&
            last.id === record.id
        ) {
            last.text += record.text;
            last.truncated ||= record.truncated;
            return;
        }
        this.pending.push(record);
    }

    private openReasoning(id: string) {
        this.recordReasoningStart({ id });
        return findExecutionJournalReasoning(this.document, id);
    }

    private async flush(): Promise<void> {
        if (this.pending.length === 0) {
            return;
        }
        const records = this.pending;
        this.pending = [];
        await this.enqueueWrite(async () => {
            await appendExecutionJournalRecords(this.path, records);
            this.sink?.written(records, this.document);
        });
    }

    private writeSnapshot(): Promise<void> {
        const serialized = JSON.stringify(this.document);
        return this.enqueueWrite(() => writeExecutionJournalSnapshot(this.path, serialized));
    }

    private enqueueWrite(task: () => Promise<void>): Promise<void> {
        const write = this.writeChain.then(task);
        this.writeChain = write.catch(() => undefined);
        return write;
    }
}
