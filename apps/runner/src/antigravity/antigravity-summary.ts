import { Database } from 'bun:sqlite';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod';

const opening =
    '<CONTEXT_SUMMARY>\nThe following is a summary of the conversation history that has been truncated';
const logs = '\n# Conversation Logs\nStart with the compact transcript';
const closing = '</CONTEXT_SUMMARY>';
const cutOff = /<truncated \d+ bytes>\s*$/u;
const stepSchema = z.object({ content: z.string().optional(), type: z.string() });
const callSchema = z.object({ data: z.instanceof(Uint8Array) }).nullable();

export interface ReadSummary {
    readonly sent: string;
    readonly summary: string;
}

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
        const end = sent.indexOf(closing, sent.indexOf(logs, start));
        return start < 0 || end < 0
            ? null
            : { sent: sent.slice(start), summary: sent.slice(start, end) };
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
    const summary = last ? stepSchema.parse(JSON.parse(last)).content : undefined;
    return summary === undefined ? null : { sent: summary, summary };
}

export function keepsNotes(summary: string) {
    return !cutOff.test(summary.slice(0, summary.lastIndexOf(logs)));
}

function sessionsDir(processDir: string) {
    return join(processDir, 'antigravity/profile/antigravity-cli');
}
