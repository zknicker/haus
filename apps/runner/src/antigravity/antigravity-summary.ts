import { Database } from 'bun:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod';

const opening = '<CONTEXT_SUMMARY>';
const notesCutOff = /<truncated \d+ bytes>\s+# Conversation Logs/u;
const stepSchema = z.object({ content: z.string().optional(), type: z.string() });
const callSchema = z.object({ data: z.instanceof(Uint8Array) }).nullable();

export function sentSummary(processDir: string, threadId: string) {
    const path = join(sessionsDir(processDir), 'conversations', `${threadId}.db`);
    if (!existsSync(path)) {
        return null;
    }
    const session = new Database(path, { readonly: true });
    try {
        const row = session.query('select data from gen_metadata order by idx desc limit 1').get();
        const sent = Buffer.from(callSchema.parse(row)?.data ?? []).toString();
        const start = sent.lastIndexOf(opening);
        return start < 0 ? null : sent.slice(start, sent.indexOf('</CONTEXT_SUMMARY>', start));
    } finally {
        session.close();
    }
}

export function loggedSummary(processDir: string, threadId: string) {
    const log = join(
        sessionsDir(processDir),
        'brain',
        threadId,
        '.system_generated/logs/transcript_full.jsonl'
    );
    if (!existsSync(log)) {
        return null;
    }
    const last = readFileSync(log, 'utf8')
        .split('\n')
        .findLast((line) => line.includes('"type":"CHECKPOINT"'));
    return last ? (stepSchema.parse(JSON.parse(last)).content ?? null) : null;
}

export function keepsNotes(summary: string) {
    return !notesCutOff.test(summary);
}

function sessionsDir(processDir: string) {
    return join(processDir, 'antigravity/profile/antigravity-cli');
}
