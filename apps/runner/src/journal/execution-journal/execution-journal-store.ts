import { appendFile, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { ExecutionJournalDocument, ExecutionJournalMutation } from '@haus/api';
import { replayJournalRecords, serializeJournalRecord } from './execution-journal-records.ts';
import { isMissingFile } from './execution-journal-values.ts';

const fileMode = 0o600;
const directoryMode = 0o700;

export function executionJournalLogPath(snapshotPath: string) {
    return `${snapshotPath.replace(/\.json$/u, '')}.ndjson`;
}

export async function startExecutionJournalLog(
    snapshotPath: string,
    document: ExecutionJournalDocument
) {
    await mkdir(dirname(snapshotPath), { mode: directoryMode, recursive: true });
    await writeFile(
        executionJournalLogPath(snapshotPath),
        `${serializeJournalRecord({ document, type: 'open' })}\n`,
        { encoding: 'utf8', mode: fileMode }
    );
    await rm(snapshotPath, { force: true });
}

export async function appendExecutionJournalRecords(
    snapshotPath: string,
    records: ExecutionJournalMutation[]
) {
    if (records.length === 0) {
        return;
    }
    const payload = records.map((record) => serializeJournalRecord(record)).join('\n');
    await appendFile(executionJournalLogPath(snapshotPath), `${payload}\n`, {
        encoding: 'utf8',
        mode: fileMode,
    });
}

export async function writeExecutionJournalSnapshot(snapshotPath: string, serialized: string) {
    await mkdir(dirname(snapshotPath), { mode: directoryMode, recursive: true });
    const temporary = `${snapshotPath}.tmp`;
    await writeFile(temporary, serialized, { encoding: 'utf8', mode: fileMode });
    await rename(temporary, snapshotPath);
    await rm(executionJournalLogPath(snapshotPath), { force: true });
}

export async function readExecutionJournalSnapshot(snapshotPath: string) {
    const raw = await readOptionalFile(snapshotPath);
    if (raw === null) {
        return null;
    }
    try {
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

export async function readExecutionJournalLog(snapshotPath: string) {
    const raw = await readOptionalFile(executionJournalLogPath(snapshotPath));
    return raw === null ? null : replayJournalRecords(raw.split('\n'));
}

async function readOptionalFile(path: string) {
    try {
        return await readFile(path, 'utf8');
    } catch (cause) {
        if (isMissingFile(cause)) {
            return null;
        }
        throw cause;
    }
}
