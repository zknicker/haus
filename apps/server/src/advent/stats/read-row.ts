import type { SQL } from 'drizzle-orm';
import type { HausDatabase } from '../../postgres/connection.ts';

export type AdventReader = Pick<HausDatabase, 'execute'>;

export async function readRow<Row>(db: AdventReader, query: SQL): Promise<Row | null> {
    const rows = (await db.execute(query)) as unknown as Row[];
    return rows[0] ?? null;
}

export async function readCount(db: AdventReader, query: SQL): Promise<{ count: number } | null> {
    const row = await readRow<{ count: number }>(db, query);
    return row && row.count > 0 ? { count: row.count } : null;
}
