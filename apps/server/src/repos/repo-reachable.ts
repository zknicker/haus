import { type RepoReachable, repoNameSchema } from '@haus/api';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { readAppInstallationRepositories } from '../github/app-repositories.ts';
import { GithubApiError } from '../github/github-api.ts';
import type { GithubApp } from '../github/github-app.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubInstallationsTable, reposTable } from '../postgres/schema.ts';
import { requireRepoManager } from './repo-folder-access.ts';
import { readGithubConnectionId } from './repo-github-access.ts';

const reachableLimit = 500;

export async function readReachableRepos(
    db: HausDatabase,
    app: GithubApp | null,
    userId: string | null,
    input: { query?: string; serverId: string }
) {
    await requireRepoManager(db, userId, input.serverId);
    if (!(app && (await readGithubConnectionId(db, input.serverId)))) {
        return { status: 'github-not-connected' } satisfies RepoReachable;
    }
    const installations = await db
        .select({ installationId: githubInstallationsTable.installationId })
        .from(githubInstallationsTable)
        .where(
            and(
                eq(githubInstallationsTable.serverId, input.serverId),
                eq(githubInstallationsTable.status, 'active'),
                isNotNull(githubInstallationsTable.connectionId)
            )
        )
        .orderBy(asc(githubInstallationsTable.createdAt));
    if (installations.length === 0) {
        return { status: 'no-installation' } satisfies RepoReachable;
    }
    const found = await readAll(app, installations, input.query);
    if (typeof found === 'string') {
        return { status: found } satisfies RepoReachable;
    }
    const listed = await db
        .select({ repository: reposTable.repository })
        .from(reposTable)
        .where(eq(reposTable.serverId, input.serverId));
    const onServer = new Set(listed.map((row) => row.repository));
    const repos = [...found.values()].sort((left, right) =>
        left.repository.localeCompare(right.repository)
    );
    return {
        repos: repos.slice(0, reachableLimit).map((repo) => ({
            ...repo,
            onServer: onServer.has(repo.repository),
        })),
        status: 'ready',
        truncated: repos.length > reachableLimit,
    } satisfies RepoReachable;
}

async function readAll(
    app: GithubApp,
    installations: readonly { installationId: number }[],
    query: string | undefined
) {
    const needle = query?.toLowerCase();
    const found = new Map<string, { private: boolean; repository: string }>();
    try {
        for (const installation of installations) {
            const repositories = await readAppInstallationRepositories(
                app,
                installation.installationId
            );
            for (const repository of repositories) {
                const name = repoNameSchema.safeParse(repository.fullName);
                if (name.success && (!needle || name.data.includes(needle))) {
                    found.set(name.data, { private: repository.private, repository: name.data });
                }
            }
        }
    } catch (cause) {
        if (cause instanceof GithubApiError) {
            return 'github-unavailable' as const;
        }
        throw cause;
    }
    return found;
}
