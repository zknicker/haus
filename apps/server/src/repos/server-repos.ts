import { and, eq } from 'drizzle-orm';
import { readAppRepositoryReach } from '../github/app-repositories.ts';
import type { GithubApp } from '../github/github-app.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { repoFoldersTable, reposTable } from '../postgres/schema.ts';
import { computerUpdatedTopic, repoUpdatedTopic } from '../realtime/topics.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { RepoFolderRefusalError } from './repo-errors.ts';
import { requireRepoManager } from './repo-folder-access.ts';
import { isRepoOnServer } from './repo-folder-read.ts';
import { upsertRepo } from './repo-folder-write.ts';
import { readGithubConnectionId, readLiveInstallations } from './repo-installations.ts';

interface RepoInput {
    repository: string;
    serverId: string;
}

export async function addServerRepo(
    db: HausDatabase,
    app: GithubApp | null,
    userId: string | null,
    input: RepoInput
) {
    await requireRepoManager(db, userId, input.serverId);
    const { repository, serverId } = input;
    if (await isRepoOnServer(db, input)) {
        return { added: false, repository };
    }
    if (!(app && (await readGithubConnectionId(db, serverId)))) {
        throw refused(
            `GitHub is not connected to this Server. Connect it under Haus → GitHub, then add ${repository}.`
        );
    }
    const installations = await readLiveInstallations(db, serverId);
    if (![...installations.values()].some(({ status }) => status === 'active')) {
        throw refused(
            `The Haus GitHub App is not installed on any GitHub account. Install it under Haus → GitHub, then add ${repository}.`
        );
    }
    const [owner = ''] = repository.split('/');
    const installation = installations.get(owner);
    const reach =
        installation?.status === 'active'
            ? await readAppRepositoryReach(app, installation.installationId, repository)
            : 'unreachable';
    if (reach === 'unavailable') {
        throw refused(
            `GitHub did not answer whether the Haus GitHub App reaches ${repository}. Try again shortly.`
        );
    }
    if (reach === 'unreachable') {
        throw refused(
            `The Haus GitHub App cannot reach ${repository}. Check the name, or give the App access to it under Haus → GitHub.`
        );
    }
    const added = await upsertRepo(db, input);
    if (added) {
        repoUpdatedTopic.announce({ serverId });
    }
    return { added, repository };
}

export async function removeServerRepo(db: HausDatabase, userId: string | null, input: RepoInput) {
    await requireRepoManager(db, userId, input.serverId);
    const { repository, serverId } = input;
    const removed = await db.transaction(async (tx) => {
        await lockServerRow(tx, serverId);
        const devices = await tx
            .select({ computerId: repoFoldersTable.computerId })
            .from(repoFoldersTable)
            .where(
                and(
                    eq(repoFoldersTable.serverId, serverId),
                    eq(repoFoldersTable.repository, repository)
                )
            );
        const deleted = await tx
            .delete(reposTable)
            .where(and(eq(reposTable.serverId, serverId), eq(reposTable.repository, repository)))
            .returning({ repository: reposTable.repository });
        return deleted.length > 0 ? devices.map((device) => device.computerId) : null;
    });
    if (removed === null) {
        return { removed: false, repository };
    }
    repoUpdatedTopic.announce({ serverId });
    for (const computerId of removed) {
        computerUpdatedTopic.announce({ computerId, serverId });
    }
    return { removed: true, repository };
}

function refused(message: string) {
    return new RepoFolderRefusalError('failed', message);
}
