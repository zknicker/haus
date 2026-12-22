import { and, asc, eq, ne } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubInstallationsTable, mcpConnectionsTable } from '../postgres/schema.ts';

type Reader = Pick<HausDatabase, 'select'>;

export type LiveInstallation = Pick<
    typeof githubInstallationsTable.$inferSelect,
    | 'accountId'
    | 'accountLogin'
    | 'accountType'
    | 'installationId'
    | 'repositorySelection'
    | 'status'
>;

export async function readGithubConnectionId(db: Reader, serverId: string) {
    const [connection] = await db
        .select({ id: mcpConnectionsTable.id })
        .from(mcpConnectionsTable)
        .where(
            and(
                eq(mcpConnectionsTable.serverId, serverId),
                eq(mcpConnectionsTable.preset, 'github')
            )
        )
        .orderBy(asc(mcpConnectionsTable.createdAt))
        .limit(1);
    return connection?.id ?? null;
}

export async function readLiveInstallations(db: Reader, serverId: string) {
    const rows = await db
        .select({
            accountId: githubInstallationsTable.accountId,
            accountLogin: githubInstallationsTable.accountLogin,
            accountType: githubInstallationsTable.accountType,
            installationId: githubInstallationsTable.installationId,
            repositorySelection: githubInstallationsTable.repositorySelection,
            status: githubInstallationsTable.status,
        })
        .from(githubInstallationsTable)
        .where(
            and(
                eq(githubInstallationsTable.serverId, serverId),
                ne(githubInstallationsTable.status, 'removed')
            )
        )
        .orderBy(asc(githubInstallationsTable.createdAt));
    const byOwner = new Map<string, LiveInstallation>();
    for (const row of rows) {
        const owner = row.accountLogin.toLowerCase();
        if (!byOwner.has(owner) || row.status === 'active') {
            byOwner.set(owner, row);
        }
    }
    return byOwner;
}
