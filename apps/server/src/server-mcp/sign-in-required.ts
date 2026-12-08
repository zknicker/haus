import { and, eq, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { mcpConnectionsTable, mcpSecretsTable } from '../postgres/schema.ts';
import { mcpUpdatedTopic } from '../realtime/topics.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { McpUpstreamError } from './errors.ts';

export async function markMcpSignInRequired(
    db: HausDatabase,
    connectionId: string,
    cause: unknown
): Promise<void> {
    if (!(cause instanceof McpUpstreamError && cause.code === 'MCP_AUTH_REQUIRED')) {
        return;
    }
    const [connection] = await db
        .select({ serverId: mcpConnectionsTable.serverId })
        .from(mcpConnectionsTable)
        .where(eq(mcpConnectionsTable.id, connectionId))
        .limit(1);
    if (!connection) {
        return;
    }
    const updated = await db.transaction(async (tx) => {
        await lockServerRow(tx, connection.serverId);
        return await tx
            .update(mcpConnectionsTable)
            .set({ connected: false })
            .where(
                and(
                    eq(mcpConnectionsTable.id, connectionId),
                    eq(mcpConnectionsTable.auth, 'oauth'),
                    eq(mcpConnectionsTable.connected, true),
                    sql`not exists (
                        select 1 from ${mcpSecretsTable}
                        where ${mcpSecretsTable.connectionId} = ${connectionId}
                          and jsonb_typeof(${mcpSecretsTable.secret} -> 'tokens') = 'object'
                    )`
                )
            )
            .returning({ serverId: mcpConnectionsTable.serverId });
    });
    if (updated.length > 0) {
        mcpUpdatedTopic.announce({ serverId: connection.serverId });
    }
}
