import type { ReposFolder } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable } from '../postgres/schema.ts';
import { computerUpdatedTopic } from '../realtime/topics.ts';
import { askComputer, type RepoConnections } from './computer-ask.ts';
import { type RepoFolderAccess, requireRepoFolderEditor } from './repo-folder-access.ts';

interface Scope {
    computerId: string;
    serverId: string;
}

export function reposFolderOf(
    access: Pick<RepoFolderAccess, 'defaultReposFolder' | 'reposFolder'>
) {
    const folder: ReposFolder =
        access.reposFolder === null
            ? { kind: 'default', path: access.defaultReposFolder }
            : { kind: 'chosen', path: access.reposFolder };
    return folder;
}

export async function setReposFolderFromApp(
    db: HausDatabase,
    connections: RepoConnections,
    userId: string | null,
    input: Scope & { path: string | null }
) {
    const editor = await requireRepoFolderEditor(db, userId, input);
    if (input.path === null) {
        return await storeReposFolder(db, editor, null);
    }
    const prepared = await askComputer(connections, editor, {
        kind: 'prepare-repos-folder',
        path: input.path,
    });
    return await storeReposFolder(db, editor, prepared.isDefault ? null : prepared.path);
}

export async function setReposFolderFromCli(
    db: HausDatabase,
    userId: string,
    input: Scope & { path: string | null }
) {
    const editor = await requireRepoFolderEditor(db, userId, input);
    return await storeReposFolder(db, editor, input.path);
}

async function storeReposFolder(db: HausDatabase, editor: RepoFolderAccess, path: string | null) {
    await db
        .update(computersTable)
        .set({ reposFolder: path })
        .where(
            and(
                eq(computersTable.serverId, editor.serverId),
                eq(computersTable.id, editor.computerId)
            )
        );
    computerUpdatedTopic.announce({ computerId: editor.computerId, serverId: editor.serverId });
    return { reposFolder: reposFolderOf({ ...editor, reposFolder: path }) };
}
