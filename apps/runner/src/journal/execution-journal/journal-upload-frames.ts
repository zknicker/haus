import {
    type AgentExecutionJournalRecordsFrame,
    type AgentExecutionOutline,
    EXECUTION_JOURNAL_UPLOAD_MAX_RECORDS,
    type ExecutionJournalUploadRecord,
} from '@haus/api';

export const RECORD_BUDGET_BYTES = 768 * 1024;
const clipSteps = [65_536, 16_384, 4096, 1024] as const;
const omitted = '[omitted: this value exceeded the journal upload size]';

export interface SequencedRecord {
    bytes: number;
    record: ExecutionJournalUploadRecord;
    sequence: number;
}

export function fitRecord(record: ExecutionJournalUploadRecord) {
    let bytes = sizeOf(record);
    if (bytes <= RECORD_BUDGET_BYTES) {
        return { bytes, record } satisfies {
            bytes: number;
            record: ExecutionJournalUploadRecord;
        };
    }
    for (const cap of clipSteps) {
        const clipped = clipStrings(record, cap) as ExecutionJournalUploadRecord;
        bytes = sizeOf(clipped);
        if (bytes <= RECORD_BUDGET_BYTES) {
            return { bytes, record: clipped } satisfies {
                bytes: number;
                record: ExecutionJournalUploadRecord;
            };
        }
    }
    const dropped = dropPayload(record);
    return { bytes: sizeOf(dropped), record: dropped } satisfies {
        bytes: number;
        record: ExecutionJournalUploadRecord;
    };
}

export interface QueuedFrame {
    bytes: number;
    frame: AgentExecutionJournalRecordsFrame;
}

export function packFrames(input: {
    agentId: string;
    outline?: AgentExecutionOutline;
    records: readonly SequencedRecord[];
    runId: string;
    runStartedAt: string;
}) {
    const groups: SequencedRecord[][] = [];
    let current: SequencedRecord[] = [];
    let bytes = 0;
    for (const entry of input.records) {
        if (
            current.length > 0 &&
            (bytes + entry.bytes > RECORD_BUDGET_BYTES ||
                current.length >= EXECUTION_JOURNAL_UPLOAD_MAX_RECORDS)
        ) {
            groups.push(current);
            current = [];
            bytes = 0;
        }
        current.push(entry);
        bytes += entry.bytes;
    }
    if (current.length > 0) {
        groups.push(current);
    }
    return groups.map((group, index) => ({
        bytes: group.reduce((total, entry) => total + entry.bytes, 0),
        frame: {
            agentId: input.agentId,
            ...(input.outline && index === groups.length - 1 ? { outline: input.outline } : {}),
            records: group.map(({ record, sequence }) => ({ record, sequence })),
            runId: input.runId,
            runStartedAt: input.runStartedAt,
            type: 'agent-execution-journal-records' as const,
        },
    }));
}

export function frameSequence(frame: AgentExecutionJournalRecordsFrame) {
    return frame.records.at(-1)?.sequence ?? 0;
}

function sizeOf(value: unknown) {
    return Buffer.byteLength(JSON.stringify(value), 'utf8') + 32;
}

function clipStrings(value: unknown, cap: number) {
    if (typeof value === 'string') {
        return value.length > cap
            ? `${value.slice(0, cap)}\n…[truncated ${String(value.length - cap)} more characters for upload]`
            : value;
    }
    if (Array.isArray(value)) {
        const items: unknown[] = value.map((item) => clipStrings(item, cap));
        return items;
    }
    if (value && typeof value === 'object') {
        const entries: Record<string, unknown> = Object.fromEntries(
            Object.entries(value).map(([key, item]) => [key, clipStrings(item, cap)])
        );
        return entries;
    }
    return value;
}

function dropPayload(record: ExecutionJournalUploadRecord) {
    switch (record.type) {
        case 'tool-call':
            return { ...record, input: omitted } satisfies ExecutionJournalUploadRecord;
        case 'tool-result':
            return { ...record, output: omitted } satisfies ExecutionJournalUploadRecord;
        case 'tool': {
            const { final, preliminary, ...tool } = record.tool;
            const keep = (result: typeof final) =>
                result && { observedAt: result.observedAt, output: omitted };
            return {
                tool: {
                    ...tool,
                    error: tool.error === undefined ? undefined : omitted,
                    final: keep(final),
                    input: omitted,
                    output: omitted,
                    preliminary: keep(preliminary),
                },
                type: 'tool',
            } satisfies ExecutionJournalUploadRecord;
        }
        case 'open':
            return {
                ...record,
                document: { ...record.document, error: omitted },
            } satisfies ExecutionJournalUploadRecord;
        case 'interrupt':
        case 'finish':
            return { ...record, error: omitted } satisfies ExecutionJournalUploadRecord;
        default:
            return record;
    }
}
