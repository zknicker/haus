import type { Task, TaskListItem } from '@haus/api';
import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { deploymentFailed } from '../github/pull-deployments.ts';
import { toPullRequestReading } from '../github/pull-request-readings.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { pullRequestReadingsTable, taskPullRequestsTable } from '../postgres/schema.ts';

export async function readTaskPullRequestReadings(
    db: Pick<HausDatabase, 'select'>,
    task: { id: string; serverId: string }
) {
    const rows = await db
        .select({ reading: pullRequestReadingsTable })
        .from(taskPullRequestsTable)
        .innerJoin(
            pullRequestReadingsTable,
            and(
                eq(pullRequestReadingsTable.serverId, taskPullRequestsTable.serverId),
                eq(pullRequestReadingsTable.repository, taskPullRequestsTable.repository),
                eq(pullRequestReadingsTable.number, taskPullRequestsTable.number)
            )
        )
        .where(
            and(
                eq(taskPullRequestsTable.serverId, task.serverId),
                eq(taskPullRequestsTable.taskId, task.id)
            )
        )
        .orderBy(asc(taskPullRequestsTable.createdAt))
        .limit(20);
    return rows.map((row) => toPullRequestReading(row.reading));
}

export async function withTaskPullStatuses(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    tasks: Task[]
) {
    if (!tasks.length) {
        return tasks;
    }
    const links = taskPullRequestsTable;
    const readings = pullRequestReadingsTable;
    const rows = await db
        .select({
            taskId: links.taskId,
            status: {
                additions: readings.additions,
                checks: readings.checks,
                deletions: readings.deletions,
                deploymentFailed,
                number: readings.number,
                repository: readings.repository,
                review: readings.review,
                state: readings.state,
            },
        })
        .from(links)
        .innerJoin(
            readings,
            and(
                eq(readings.serverId, links.serverId),
                eq(readings.repository, links.repository),
                eq(readings.number, links.number)
            )
        )
        .where(
            and(
                eq(links.serverId, serverId),
                inArray(
                    links.taskId,
                    tasks.map((task) => task.id)
                ),
                or(inArray(readings.state, ['open', 'draft']), deploymentFailed)
            )
        )
        .orderBy(asc(links.createdAt));
    const byTask = new Map<string, typeof rows>();
    for (const row of rows) {
        const entries = byTask.get(row.taskId) ?? [];
        entries.push(row);
        byTask.set(row.taskId, entries);
    }
    return tasks.map((task) => {
        const pulls = byTask.get(task.id);
        return pulls
            ? ({ ...task, pullStatuses: pulls.map((row) => row.status) } satisfies TaskListItem)
            : task;
    });
}
