import type { PullRequestMergeInput, PullRequestMergeResult } from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { pullRequestReadingsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { GithubApiError, githubRequest } from './github-api.ts';
import type { GithubApp } from './github-app.ts';
import { openPullRequestAccess } from './pull-request-access.ts';

export async function mergePullRequest(
    { app, db }: { app: GithubApp | null; db: HausDatabase },
    member: HausUser | null,
    input: PullRequestMergeInput
) {
    await requireServerMembership(db, member, input.serverId);
    const access = app ? await openPullRequestAccess(db, app, input) : null;
    if (!access) {
        return refused('Haus cannot reach this repository on GitHub.');
    }
    const { number, repository, token } = access.source;
    try {
        await githubRequest(
            {
                body: { merge_method: input.method, sha: input.headSha },
                credential: { kind: 'installation', token },
                method: 'PUT',
                path: `/repos/${repository}/pulls/${number}/merge`,
            },
            access.transport
        );
    } catch (cause) {
        if (!(cause instanceof GithubApiError) || cause.failure === 'retryable') {
            throw cause;
        }
        return refused(mergeRefusal(cause));
    }
    await requestReading(db, input);
    return { kind: 'merged' } satisfies PullRequestMergeResult;
}

export function mergeRefusal({ detail, status }: Pick<GithubApiError, 'detail' | 'status'>) {
    if (status === 409) {
        return 'The branch changed since you opened this page. Check it again, then merge.';
    }
    if (detail && /workflow/iu.test(detail) && status === 403) {
        return 'It changes a GitHub Actions workflow, and Haus is not allowed to do that. Merge it on GitHub.';
    }
    if (status === 401 || status === 403 || status === 404) {
        return 'Haus is not allowed to merge in this repository.';
    }
    if (!detail || /not mergeable/iu.test(detail)) {
        return 'GitHub says this cannot be merged right now.';
    }
    return `GitHub said: ${detail}`;
}

async function requestReading(db: HausDatabase, input: PullRequestMergeInput) {
    const table = pullRequestReadingsTable;
    await db
        .update(table)
        .set({ refreshRequestedAt: sql`coalesce(${table.refreshRequestedAt}, ${new Date()})` })
        .where(
            and(
                eq(table.serverId, input.serverId),
                eq(table.repository, input.repository),
                eq(table.number, input.number)
            )
        );
}

function refused(reason: string) {
    return { kind: 'refused', reason } satisfies PullRequestMergeResult;
}
