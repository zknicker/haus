import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as z from 'zod';

const cutNote =
    'The checkpoint summary has been truncated due to hitting max length. Please see the conversation log file for the full conversation.';

const stepSchema = z.object({ content: z.string().optional(), type: z.string() });

export function lastSummary(processDir: string, threadId: string) {
    const log = join(
        processDir,
        'antigravity/profile/antigravity-cli/brain',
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
    return !summary.trimEnd().endsWith(cutNote);
}
