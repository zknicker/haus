import {
    applyExecutionJournalMutation,
    type ExecutionJournalDocument,
    type ExecutionJournalMutation,
} from '@haus/api';

export interface JournalOpenRecord {
    document: ExecutionJournalDocument;
    type: 'open';
}

export type JournalRecord = ExecutionJournalMutation | JournalOpenRecord;

export function serializeJournalRecord(record: JournalRecord): string {
    return JSON.stringify(record);
}

export function replayJournalRecords(lines: string[]): ExecutionJournalDocument | null {
    const records = parseJournalRecords(lines);
    const [first, ...rest] = records;
    if (first?.type !== 'open') {
        return null;
    }
    const document = first.document;
    for (const record of rest) {
        if (record.type !== 'open') {
            applyExecutionJournalMutation(document, record);
        }
    }
    return document;
}

function parseJournalRecords(lines: string[]): JournalRecord[] {
    const present = lines.filter((line) => line.length > 0);
    const records: JournalRecord[] = [];
    for (const [index, line] of present.entries()) {
        try {
            records.push(JSON.parse(line) as JournalRecord);
        } catch (cause) {
            if (index === present.length - 1) {
                break;
            }
            throw new Error('The execution journal log holds a corrupt record.', { cause });
        }
    }
    return records;
}
