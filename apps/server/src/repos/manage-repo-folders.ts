import type { HausDatabase } from '../postgres/connection.ts';
import { computerUpdatedTopic, repoUpdatedTopic } from '../realtime/topics.ts';
import { askComputer, type RepoConnections, requireNoWorktrees } from './computer-ask.ts';
import { RepoFolderRefusalError } from './repo-errors.ts';
import {
    type RepoFolderAccess,
    requireRepoFolderEditor,
    requireRepoFolderRemover,
} from './repo-folder-access.ts';
import { readComputerRepoFolders, readRepoFolder } from './repo-folder-read.ts';
import { deleteRepoFolder, repoAtPath, repointRepoFolder } from './repo-folder-write.ts';

interface Scope {
    computerId: string;
    serverId: string;
}

export async function removeRepoFolder(
    db: HausDatabase,
    connections: RepoConnections,
    userId: string | null,
    input: Scope & { repository: string }
) {
    const access = await requireRepoFolderRemover(db, userId, input);
    const folder = await readRepoFolder(db, input);
    if (!folder) {
        return { removed: false, repository: input.repository };
    }
    const isClone = folder.addedByUserId === null;
    await requireNoWorktrees(
        connections,
        access,
        folder.path,
        isClone ? 'Remove the clone' : 'Unlink the folder'
    );
    if (isClone) {
        await askComputer(connections, access, {
            kind: 'remove-clone',
            path: folder.path,
            reposFolder: access.reposFolder,
            repository: input.repository.toLowerCase(),
        });
    }
    const removed = await deleteRepoFolder(db, input);
    if (removed) {
        announceFolders(input);
    }
    return { removed, repository: input.repository };
}

export async function changeRepoFolder(
    db: HausDatabase,
    connections: RepoConnections,
    userId: string | null,
    input: Scope & { path: string; repository: string }
) {
    const access = await requireRepoFolderEditor(db, userId, input);
    const folder = await readRepoFolder(db, input);
    if (!folder) {
        throw new RepoFolderRefusalError(
            'missing',
            `${access.name} has no folder for ${input.repository}.`
        );
    }
    if (folder.addedByUserId === null) {
        throw new RepoFolderRefusalError(
            'conflict',
            `${access.name}'s folder for ${input.repository} is Haus's own clone, which stays where Haus made it. Remove the clone, then link your checkout.`
        );
    }
    const inspected = await askComputer(connections, access, {
        kind: 'inspect',
        path: input.path,
    });
    if (inspected.repository !== input.repository) {
        throw new RepoFolderRefusalError(
            'failed',
            `${inspected.path} is a checkout of ${inspected.repository}, not ${input.repository}.`
        );
    }
    if (inspected.path === folder.path) {
        return { changed: false, path: folder.path, repository: input.repository };
    }
    const taken = await repoAtPath(db, access, inspected.path);
    if (taken) {
        throw new RepoFolderRefusalError(
            'conflict',
            `${inspected.path} is already ${access.name}'s folder for ${taken}.`
        );
    }
    await requireNoWorktrees(connections, access, folder.path, 'Change the folder');
    await repointRepoFolder(db, access, { path: inspected.path, repository: input.repository });
    announceFolders(input);
    return { changed: true, path: inspected.path, repository: input.repository };
}

export async function readRepoFolderStates(
    db: HausDatabase,
    connections: RepoConnections,
    access: Pick<RepoFolderAccess, 'computerId' | 'name' | 'serverId'>
) {
    const folders = await readComputerRepoFolders(db, access);
    if (folders.length === 0) {
        return { states: [] };
    }
    const answer = await askComputer(connections, access, {
        folders: folders.map(({ path, repository }) => ({ path, repository })),
        kind: 'check',
    });
    return { states: answer.states };
}

export function announceFolders(scope: Scope) {
    computerUpdatedTopic.announce({ computerId: scope.computerId, serverId: scope.serverId });
    repoUpdatedTopic.announce({ serverId: scope.serverId });
}
