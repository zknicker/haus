import type { ComputerRepoScan, RepoCheckoutFound } from '@haus/api';
import { eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { reposTable } from '../postgres/schema.ts';
import { askComputer, type RepoConnections } from './computer-ask.ts';
import { requireRepoFolderEditor } from './repo-folder-access.ts';
import { readComputerRepoFolders } from './repo-folder-read.ts';

interface Scope {
    computerId: string;
    serverId: string;
}

export async function scanRepoFoldersFromApp(
    db: HausDatabase,
    connections: RepoConnections,
    userId: string | null,
    input: Scope & { path: string }
) {
    const editor = await requireRepoFolderEditor(db, userId, input);
    const answer = await askComputer(connections, editor, { kind: 'scan', path: input.path });
    return await annotateScan(db, input, answer);
}

export async function scanRepoFoldersFromCli(
    db: HausDatabase,
    userId: string,
    input: Scope & { checkouts: readonly RepoCheckoutFound[]; path: string }
) {
    await requireRepoFolderEditor(db, userId, input);
    return await annotateScan(db, input, input);
}

async function annotateScan(
    db: HausDatabase,
    scope: Scope,
    scan: { checkouts: readonly RepoCheckoutFound[]; path: string }
) {
    const [listed, folders] = await Promise.all([
        db
            .select({ repository: reposTable.repository })
            .from(reposTable)
            .where(eq(reposTable.serverId, scope.serverId)),
        readComputerRepoFolders(db, scope),
    ]);
    const onServer = new Set(listed.map((row) => row.repository));
    const byRepo = new Map(folders.map((folder) => [folder.repository, folder]));
    return {
        checkouts: scan.checkouts.map((checkout) => {
            const folder = byRepo.get(checkout.repository);
            return {
                deviceFolder: folder ? { kind: folder.kind, path: folder.path } : null,
                onServer: onServer.has(checkout.repository),
                path: checkout.path,
                repository: checkout.repository,
            };
        }),
        path: scan.path,
    } satisfies ComputerRepoScan;
}
