import { Database } from 'bun:sqlite';
import { z } from 'zod';

export const response = z.strictObject({
    open: z.array(z.string()).max(1),
    proposals: z
        .array(
            z.strictObject({
                to: z.string(),
                text: z.string().trim().min(1).max(220),
                sources: z.array(z.string()).min(1),
            })
        )
        .max(3),
    checkpoint: z.string().max(1000),
});
export interface RecordSource {
    id: string;
    revision: string;
    context?: boolean;
    read: () => Promise<{
        evidence: unknown;
        files?: { id: string; name: string; read: () => Promise<unknown> }[];
    }>;
}
export interface Snapshot {
    binding: string;
    operator?: string;
    work?: unknown;
    captain: { handle: string; role: string };
    records: RecordSource[];
    verify: () => Promise<void>;
}
export type Research = (packet: unknown) => Promise<unknown>;

export function journal(path: string) {
    const db = new Database(path, { create: true, strict: true });
    db.run('create table if not exists seen (key text primary key)');
    db.run(
        'create table if not exists runs (at text, changes integer, previews text, checkpoint text, opened integer)'
    );
    db.run('create table if not exists scope (binding text primary key)');
    return db;
}

export async function preview(
    db: Database,
    source: Snapshot,
    research: Research,
    onReviewed?: (proposals: z.infer<typeof response>['proposals']) => void
) {
    db.run('begin immediate');
    try {
        const previous = db.query<{ binding: string }, []>('select binding from scope').get();
        if (previous && previous.binding !== source.binding) {
            throw new Error('Account, grant or Captain changed. Start a separate journal.');
        }
        db.run('insert or ignore into scope values (?)', [source.binding]);
        const known = db.query('select 1 from seen where key=?');
        const key = (record: RecordSource) => JSON.stringify([record.id, record.revision]);
        const unique = new Map(source.records.map((record) => [key(record), record]));
        const pending = [...unique.values()].filter((record) => !known.get(key(record)));
        const changes = pending.filter((record) => !record.context).slice(0, 20);
        const state = db
            .query<{ checkpoint: string }, []>(
                'select checkpoint from runs order by rowid desc limit 1'
            )
            .get();
        const result = changes.length
            ? await evaluate(source, changes, research, state?.checkpoint ?? '')
            : null;
        await source.verify();
        if (result) {
            onReviewed?.(result.proposals);
            db.run('insert into runs values (?,?,?,?,?)', [
                new Date().toISOString(),
                changes.length,
                JSON.stringify(result.proposals),
                result.checkpoint,
                result.opened,
            ]);
        }
        for (const record of [...changes, ...pending.filter((r) => r.context)]) {
            db.run('insert into seen values (?)', [key(record)]);
        }
        db.run('commit');
        return result
            ? {
                  ...result,
                  backlog: pending.filter((record) => !record.context).length - changes.length,
              }
            : null;
    } catch (cause) {
        db.run('rollback');
        throw cause;
    }
}

async function evaluate(
    source: Snapshot,
    changes: RecordSource[],
    research: Research,
    checkpoint: string
) {
    const files = new Map<string, () => Promise<unknown>>();
    const evidence = new Map<string, unknown>();
    const nearby = source.records.filter(
        (record) =>
            (record.context || record.id.startsWith('calendar/')) && !changes.includes(record)
    );
    const relevant = [...changes, ...nearby.slice(0, 50)];
    for (const record of relevant) {
        const value = await record.read();
        for (const file of value.files ?? []) {
            files.set(file.id, file.read);
        }
        evidence.set(record.id, {
            record: value.evidence,
            attachments: value.files?.map(({ id, name }) => ({ id, name })),
        });
    }
    const changed = changes.map((c) => c.id);
    const ask = async (final: boolean) => {
        await source.verify();
        const packet = {
            now: new Date().toISOString(),
            captain: source.captain,
            work: source.work,
            checkpoint,
            changed,
            records: Object.fromEntries(evidence),
            final,
        };
        return response.parse(await research(packet));
    };
    let reply = await ask(files.size === 0);
    const opened = new Set(reply.open);
    if (opened.size) {
        if (reply.proposals.length) {
            throw new Error('Resolve attachment requests before proposing notes.');
        }
        for (const id of opened) {
            const read = files.get(id);
            if (!read) {
                throw new Error('Unknown attachment.');
            }
            const result = await read();
            if (result && typeof result === 'object' && 'text' in result && result.text) {
                evidence.set(id, result);
            } else {
                evidence.set(id, { unavailable: true });
            }
        }
        reply = await ask(true);
        if (reply.open.length) {
            throw new Error('Attachment requests exceeded the preview limit.');
        }
    }
    for (const proposal of reply.proposals) {
        if (
            proposal.to !== source.captain.handle ||
            !proposal.sources.every((id) => {
                const item = evidence.get(id);
                return item && !(typeof item === 'object' && 'unavailable' in item);
            })
        ) {
            throw new Error('Invalid recipient or evidence.');
        }
        if (!proposal.sources.some((id) => changed.includes(id) || opened.has(id))) {
            throw new Error('Proposal has no changed evidence.');
        }
    }
    return { proposals: reply.proposals, checkpoint: reply.checkpoint, opened: opened.size };
}
