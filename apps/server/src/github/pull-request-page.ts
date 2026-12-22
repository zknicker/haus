import type { PullRequestKeyInput, PullRequestPageResult } from '@haus/api';
import { and, asc, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { pullRequestReadingsTable, taskPullRequestsTable, tasksTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import type { GithubApp } from './github-app.ts';
import { openPullRequestRead } from './pull-request-access.ts';
import { pullRequestMergeability } from './pull-request-mergeability.ts';
import { readGithubPullRequestPage } from './pull-request-page-github.ts';
import {
    isoDate,
    pageChecks,
    pageComments,
    pageFile,
    pagePerson,
    pageReading,
    webUrl,
} from './pull-request-page-mapping.ts';

export async function readPullRequestPage(
    { app, db }: { app: GithubApp | null; db: HausDatabase },
    member: HausUser | null,
    key: PullRequestKeyInput
) {
    await requireServerMembership(db, member, key.serverId);
    const access = app ? await openPullRequestRead(db, app, key) : null;
    if (!access) {
        return { kind: 'unavailable', reason: 'no-access' } satisfies PullRequestPageResult;
    }
    const read = await readGithubPullRequestPage(access.source, access.transport);
    if (read.kind === 'unavailable') {
        access.forget();
        return read satisfies PullRequestPageResult;
    }
    const { pull } = read;
    const reading = pageReading(key, read, new Date());
    return {
        kind: 'page',
        page: {
            author: pagePerson(pull.user),
            baseRef: pull.base.ref,
            bodyHtml: pull.body_html ?? '',
            checks: pageChecks(read),
            comments: pageComments(read),
            commentsTruncated: read.commentsTruncated,
            commits: pull.commits,
            createdAt: isoDate(pull.created_at),
            files: read.files.map(pageFile),
            filesTruncated:
                !read.missing.includes('files') && read.files.length < pull.changed_files,
            headRef: pull.head.ref,
            mergeability: pullRequestMergeability({
                checks: reading.checks,
                methods: access.canMerge ? read.mergeMethods : [],
                pull,
                reviewDecision: read.reviewDecision,
            }),
            missing: read.missing,
            previewUrl: await readPreviewUrl(db, key, pull.head.sha),
            reading,
            tasks: await readLinkedTasks(db, key),
        },
    } satisfies PullRequestPageResult;
}

async function readPreviewUrl(db: HausDatabase, key: PullRequestKeyInput, headSha: string) {
    const [row] = await db
        .select({ deployments: pullRequestReadingsTable.deployments })
        .from(pullRequestReadingsTable)
        .where(
            and(
                eq(pullRequestReadingsTable.serverId, key.serverId),
                eq(pullRequestReadingsTable.repository, key.repository),
                eq(pullRequestReadingsTable.number, key.number)
            )
        );
    const [newest] = Object.values(row?.deployments ?? {})
        .filter((deployment) => deployment.sha === headSha && deployment.url)
        .sort((left, right) => right.id - left.id);
    return webUrl(newest?.url);
}

async function readLinkedTasks(db: HausDatabase, key: PullRequestKeyInput) {
    const tasks = await db
        .select({
            archivedAt: tasksTable.archivedAt,
            chatId: tasksTable.chatId,
            id: tasksTable.id,
            shortId: tasksTable.shortId,
            title: tasksTable.title,
        })
        .from(taskPullRequestsTable)
        .innerJoin(
            tasksTable,
            and(
                eq(tasksTable.serverId, taskPullRequestsTable.serverId),
                eq(tasksTable.id, taskPullRequestsTable.taskId)
            )
        )
        .where(
            and(
                eq(taskPullRequestsTable.serverId, key.serverId),
                eq(taskPullRequestsTable.repository, key.repository),
                eq(taskPullRequestsTable.number, key.number)
            )
        )
        .orderBy(asc(taskPullRequestsTable.createdAt));
    return tasks.map(({ archivedAt, ...task }) => ({ ...task, archived: archivedAt !== null }));
}
