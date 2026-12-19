import type { Database } from 'bun:sqlite';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { insightBatch } from '../../src/triggers/background-insight.ts';
import { pilotResponse } from './opus.ts';
import type { Research } from './preview.ts';

export function startQueue(db: Database) {
    db.run(
        'create table if not exists batches (key text primary key, payload text, at integer, timing text, fire text)'
    );
}

export function reviewPilot(db: Database, research: Research, binding: string, end: number) {
    let timing: 'now' | 'next' = 'next';
    const ask: Research = async (packet) => {
        const result = pilotResponse.parse(await research(packet));
        timing = result.proposals.some((note) => note.timing === 'now') ? 'now' : 'next';
        return {
            ...result,
            proposals: result.proposals.map(({ text, to, sources }) => ({ text, to, sources })),
        };
    };
    function queue(notes: { text: string; sources: string[] }[]) {
        if (!notes.length) {
            return;
        }
        const at = Date.now();
        const count = db
            .query<{ n: number }, [number]>(
                "select count(*) as n from batches where timing='now' and at>?"
            )
            .get(at - 86400000);
        if (count && count.n >= 2) {
            timing = 'next';
        }
        const findings = notes.map(({ text, sources }) => ({ text, sources }));
        const payload = insightBatch.parse({
            findings,
            binding,
            timing,
            expires: Math.min(end, at + 86400000),
        });
        const key = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
        db.run('insert into batches values(?,?,?,?,null)', [
            key,
            JSON.stringify(payload),
            at,
            timing,
        ]);
    }
    return { ask, queue };
}

export const destination = z.strictObject({
    id: z.string().regex(/^trg_insight_[a-zA-Z0-9_-]+$/u),
    secret: z.string().min(16),
    binding: z.string(),
});

export async function flush(
    db: Database,
    target: z.infer<typeof destination>,
    verify: () => Promise<void>
) {
    const pending = db
        .query<{ key: string; payload: string }, []>(
            'select key,payload from batches where fire is null order by at'
        )
        .all();
    for (const row of pending) {
        const batch = insightBatch.parse(JSON.parse(row.payload));
        if (batch.binding !== target.binding) {
            throw new Error('Grant changed.');
        }
        if (batch.expires <= Date.now()) {
            db.run("update batches set fire='expired' where key=?", [row.key]);
            continue;
        }
        await verify();
        const receipt = await fetch('http://127.0.0.1:18791/api/triggers/' + target.id, {
            method: 'POST',
            redirect: 'error',
            signal: AbortSignal.timeout(15000),
            headers: {
                'content-type': 'application/json',
                authorization: 'Bearer ' + target.secret,
                'idempotency-key': row.key,
            },
            body: row.payload,
        });
        if (!receipt.ok) {
            throw new Error('Insight refused', { cause: receipt.status });
        }
        const result = z
            .object({
                triggerId: z.literal(target.id),
                fireId: z.string().startsWith('trf_insight_'),
            })
            .parse(await receipt.json());
        db.run('update batches set fire=? where key=?', [result.fireId, row.key]);
    }
}
