import { type RepoReachable, repoNameSchema } from '@haus/api';
import { and, asc, eq, isNotNull } from 'drizzle-orm';
import { GithubApiError } from '../github/github-api.ts';
import type { GithubApp } from '../github/github-app.ts';
import { GithubSignInRequiredError } from '../github/github-errors.ts';
import { readGithubPickerRepositories } from '../github/repository-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubInstallationsTable, reposTable } from '../postgres/schema.ts';
import { requireRepoManager } from './repo-folder-access.ts';
import { readGithubConnectionId } from './repo-github-access.ts';

const reachableLimit = 500;
const clock = { now: () => new Date() };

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
        .select({ id: githubInstallationsTable.id, serverId: githubInstallationsTable.serverId })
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
    const found = await readAll(db, app, installations, input.query);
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
    db: HausDatabase,
    app: GithubApp,
    installations: readonly { id: string; serverId: string }[],
    query: string | undefined
) {
    const found = new Map<string, { private: boolean; repository: string }>();
    try {
        for (const installation of installations) {
            const repositories = await readGithubPickerRepositories(
                { clock, db, transport: app.transport },
                installation,
                query
            );
            for (const repository of repositories) {
                const name = repoNameSchema.safeParse(repository.fullName);
                if (name.success) {
                    found.set(name.data, { private: repository.private, repository: name.data });
                }
            }
        }
    } catch (cause) {
        if (cause instanceof GithubSignInRequiredError) {
            return 'github-not-connected' as const;
        }
        if (cause instanceof GithubApiError) {
            return 'github-unavailable' as const;
        }
        throw cause;
    }
    return found;
}
