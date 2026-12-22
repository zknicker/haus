import type { RepoList } from '@haus/api';
import { and, asc, eq } from 'drizzle-orm';
import { computerNameSql } from '../computers/computer-name.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, repoFoldersTable, reposTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';

export async function listRepos(
    db: HausDatabase,
    member: Pick<HausUser, 'id'> | null,
    serverId: string
) {
    const server = await requireServerMembership(db, member, serverId);
    const rows = await readRepoFolderRows(db, serverId);
    const repositories = [...new Set(rows.map((row) => row.repository))];
    return {
        canManage: server.role === 'owner' || server.role === 'admin',
        repos: repositories.map((repository) => ({
            devices: rows.flatMap((row) =>
                row.repository === repository && row.folder ? [row.folder] : []
            ),
            repository,
        })),
    } satisfies RepoList;
}

async function readRepoFolderRows(db: HausDatabase, serverId: string) {
    const rows = await db
        .select({
            addedByUserId: repoFoldersTable.addedByUserId,
            computerId: repoFoldersTable.computerId,
            computerName: computerNameSql,
            path: repoFoldersTable.path,
            repository: reposTable.repository,
        })
        .from(reposTable)
        .leftJoin(
            repoFoldersTable,
            and(
                eq(repoFoldersTable.serverId, reposTable.serverId),
                eq(repoFoldersTable.repository, reposTable.repository)
            )
        )
        .leftJoin(
            computersTable,
            and(
                eq(computersTable.serverId, repoFoldersTable.serverId),
                eq(computersTable.id, repoFoldersTable.computerId)
            )
        )
        .where(eq(reposTable.serverId, serverId))
        .orderBy(asc(reposTable.repository), asc(repoFoldersTable.createdAt));
    return rows.map((row) => ({
        folder:
            row.computerId && row.path
                ? {
                      computerId: row.computerId,
                      computerName: row.computerName,
                      kind:
                          row.addedByUserId === null
                              ? ('haus-clone' as const)
                              : ('linked' as const),
                      path: row.path,
                  }
                : null,
        repository: row.repository,
    }));
}
