import { sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { serversTable } from '../postgres/schema.ts';

// WARNING: Take the Server row first, before authorizing and before any Chat, message, or read row, or revocation lags and lock order deadlocks.
export async function lockServerRow(
    tx: Pick<HausDatabase, 'execute'>,
    serverId: string
): Promise<void> {
    await tx.execute(sql`select id from ${serversTable} where id = ${serverId} for update`);
}
