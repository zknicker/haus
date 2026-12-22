import { type RepoReachable, repoNameSchema } from '@haus/api';
import { readAppInstallationRepositories } from '../github/app-repositories.ts';
import { GithubApiError } from '../github/github-api.ts';
import type { GithubApp } from '../github/github-app.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { requireRepoManager } from './repo-folder-access.ts';
import { readGithubConnectionId, readLiveInstallations } from './repo-installations.ts';

export async function readReachableRepos(
    db: HausDatabase,
    app: GithubApp | null,
    userId: string | null,
    input: { owner: string; serverId: string }
) {
    await requireRepoManager(db, userId, input.serverId);
    if (!(app && (await readGithubConnectionId(db, input.serverId)))) {
        return { status: 'github-not-connected' } satisfies RepoReachable;
    }
    const installation = (await readLiveInstallations(db, input.serverId)).get(input.owner);
    if (installation?.status !== 'active') {
        return { status: 'no-installation' } satisfies RepoReachable;
    }
    try {
        const found = await readAppInstallationRepositories(app, installation.installationId);
        const repositories = found.flatMap(({ fullName }) => {
            const name = repoNameSchema.safeParse(fullName);
            return name.success ? [name.data] : [];
        });
        return {
            repositories: repositories.sort((left, right) => left.localeCompare(right)),
            status: 'ready',
        } satisfies RepoReachable;
    } catch (cause) {
        if (cause instanceof GithubApiError) {
            return { status: 'github-unavailable' } satisfies RepoReachable;
        }
        throw cause;
    }
}
