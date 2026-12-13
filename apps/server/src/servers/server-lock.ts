import { sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { serversTable } from '../postgres/schema.ts';

export async function lockServerRow(tx: Pick<HausDatabase, 'execute'>, serverId: string) {
    await tx.execute(sql`select id from ${serversTable} where id = ${serverId} for update`);
}
