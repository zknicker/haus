import type { RepoCheckoutFound } from '@haus/api';
import { eq } from 'drizzle-orm';
import { authenticateComputerLogin } from '../computers/login-session-service.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable } from '../postgres/schema.ts';
import type { RepoConnections } from './computer-ask.ts';
import { linkRepoFolderFromCli } from './link-repo-folders.ts';
import { removeRepoFolder } from './manage-repo-folders.ts';
import { RepoFolderRefusalError } from './repo-errors.ts';
import { readRepoFolderAccess } from './repo-folder-access.ts';
import { readComputerRepoFolders } from './repo-folder-read.ts';
import { scanRepoFoldersFromCli } from './repo-scan.ts';
import { reposFolderOf, setReposFolderFromCli } from './repos-folder.ts';

interface CliScope {
    accessToken: string;
    computerId: string;
}

export async function linkRepoFolderByCli(db: HausDatabase, input: CliScope & RepoCheckoutFound) {
    const scope = await resolveCli(db, input);
    return await linkRepoFolderFromCli(db, scope.userId, {
        ...scope,
        path: input.path,
        repository: input.repository,
    });
}

export async function removeRepoFolderByCli(
    db: HausDatabase,
    connections: RepoConnections,
    input: CliScope & { repository: string }
) {
    const scope = await resolveCli(db, input);
    return await removeRepoFolder(db, connections, scope.userId, {
        ...scope,
        repository: input.repository,
    });
}

export async function listRepoFoldersByCli(db: HausDatabase, input: CliScope) {
    const scope = await resolveCli(db, input);
    const access = await readRepoFolderAccess(db, scope.userId, scope);
    return {
        computerName: access.name,
        folders: await readComputerRepoFolders(db, scope),
        reposFolder: reposFolderOf(access),
    };
}

export async function scanRepoFoldersByCli(
    db: HausDatabase,
    input: CliScope & { checkouts: readonly RepoCheckoutFound[]; path: string }
) {
    const scope = await resolveCli(db, input);
    return await scanRepoFoldersFromCli(db, scope.userId, {
        ...scope,
        checkouts: input.checkouts,
        path: input.path,
    });
}

export async function setReposFolderByCli(
    db: HausDatabase,
    input: CliScope & { path: string | null }
) {
    const scope = await resolveCli(db, input);
    return await setReposFolderFromCli(db, scope.userId, { ...scope, path: input.path });
}

async function resolveCli(db: HausDatabase, input: CliScope) {
    const login = await authenticateComputerLogin(db, { accessToken: input.accessToken });
    const [computer] = await db
        .select({ serverId: computersTable.serverId })
        .from(computersTable)
        .where(eq(computersTable.id, input.computerId))
        .limit(1);
    if (!computer) {
        throw new RepoFolderRefusalError('missing', 'This Computer is no longer attached.');
    }
    return { computerId: input.computerId, serverId: computer.serverId, userId: login.userId };
}
