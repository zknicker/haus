import type { RepoAccess, RepoGithubAccess } from '@haus/api';
import { asc, eq } from 'drizzle-orm';
import { GithubApiError } from '../github/github-api.ts';
import type { GithubApp } from '../github/github-app.ts';
import { scopedTokensOf } from '../github/installation-tokens.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { reposTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import {
    type LiveInstallation,
    readGithubConnectionId,
    readLiveInstallations,
} from './repo-installations.ts';

export async function readRepoAccess(
    db: HausDatabase,
    app: GithubApp | null,
    member: Pick<HausUser, 'id'> | null,
    serverId: string
) {
    await requireServerMembership(db, member, serverId);
    const rows = await db
        .select({ repository: reposTable.repository })
        .from(reposTable)
        .where(eq(reposTable.serverId, serverId))
        .orderBy(asc(reposTable.repository));
    if (!(app && (await readGithubConnectionId(db, serverId)))) {
        return {
            repos: rows.map(({ repository }) => ({
                githubAccess: { status: 'github-not-connected' } as const,
                repository,
            })),
        } satisfies RepoAccess;
    }
    const installations = await readLiveInstallations(db, serverId);
    return {
        repos: await Promise.all(
            rows.map(async ({ repository }) => {
                const [owner = '', name = ''] = repository.split('/');
                return {
                    githubAccess: await askInstallation(app, installations.get(owner), name),
                    repository,
                };
            })
        ),
    } satisfies RepoAccess;
}

async function askInstallation(
    app: GithubApp,
    installation: LiveInstallation | undefined,
    name: string
) {
    if (!installation) {
        return { installation: null, status: 'app-needs-access' } satisfies RepoGithubAccess;
    }
    const needsAccess = {
        installation: {
            account: {
                id: installation.accountId,
                login: installation.accountLogin,
                type: installation.accountType,
            },
            githubInstallationId: installation.installationId,
        },
        status: 'app-needs-access',
    } satisfies RepoGithubAccess;
    if (installation.status !== 'active') {
        return needsAccess;
    }
    if (installation.repositorySelection === 'all') {
        return { status: 'ready' } satisfies RepoGithubAccess;
    }
    try {
        await scopedTokensOf(app).read(installation.installationId, {
            permissions: { contents: 'read' },
            repositories: [name],
        });
        return { status: 'ready' } satisfies RepoGithubAccess;
    } catch (cause) {
        if (cause instanceof GithubApiError) {
            return cause.failure === 'retryable'
                ? ({ status: 'github-unavailable' } satisfies RepoGithubAccess)
                : needsAccess;
        }
        throw cause;
    }
}
