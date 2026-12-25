import type { TaskActor } from '@haus/api';
import { and, eq, isNotNull } from 'drizzle-orm';
import { actorLabel } from '../issues/issue-inbox.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { taskPullRequestsTable, tasksTable } from '../postgres/schema.ts';
import { queueCrewFinish, readLinkedIssueCodes } from './crew-finish.ts';
import { isActiveCaptain } from './task-captain.ts';
import { taskForAgent } from './task-descendants.ts';

interface EndingTask {
    captainId: string | null;
    id: string;
    serverId: string;
    shortId: string;
    title: string;
}

export async function reportTaskArchived(
    tx: HausDatabase,
    actor: TaskActor,
    task: EndingTask & { version: number }
) {
    const { captainId, serverId } = task;
    if (
        !captainId ||
        (actor.kind === 'agent' && actor.agentId === captainId) ||
        !(await isActiveCaptain(tx, { captainId, serverId }))
    ) {
        return [];
    }
    const wake = await queueCrewFinish(tx, {
        agentId: captainId,
        finish: {
            by: await archiverLabel(tx, serverId, actor),
            ending: 'archived',
            id: `crew-finish:${task.id}:archived:${task.version}`,
            ...(await describeTask(tx, task)),
        },
        serverId,
    });
    return [wake];
}

export async function reportPullRequestMerged(
    tx: HausDatabase,
    reading: { number: number; repository: string; serverId: string }
) {
    const { serverId } = reading;
    const pullRequest = `${reading.repository}#${reading.number}`;
    const tasks = await tx
        .select({
            captainId: tasksTable.captainId,
            id: tasksTable.id,
            serverId: tasksTable.serverId,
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
                eq(taskPullRequestsTable.serverId, serverId),
                eq(taskPullRequestsTable.repository, reading.repository),
                eq(taskPullRequestsTable.number, reading.number),
                isNotNull(tasksTable.captainId)
            )
        );
    const wakes: { agentId: string; serverId: string }[] = [];
    for (const task of tasks) {
        const { captainId } = task;
        if (captainId && (await isActiveCaptain(tx, { captainId, serverId }))) {
            const wake = await queueCrewFinish(tx, {
                agentId: captainId,
                finish: {
                    ending: 'merged',
                    id: `crew-finish:${task.id}:merged:${pullRequest}`,
                    pullRequest,
                    ...(await describeTask(tx, task)),
                },
                serverId,
            });
            wakes.push(wake);
        }
    }
    return wakes;
}

async function describeTask(tx: HausDatabase, task: EndingTask) {
    return {
        issueCodes: await readLinkedIssueCodes(tx, task.serverId, task.id),
        taskShortId: task.shortId,
        title: task.title,
    };
}

async function archiverLabel(tx: HausDatabase, serverId: string, actor: TaskActor) {
    if (actor.kind === 'user') {
        return await actorLabel(tx, serverId, actor);
    }
    const task = await taskForAgent(tx, serverId, actor.agentId);
    return await actorLabel(
        tx,
        serverId,
        task ? { kind: 'task', taskId: task.id } : { agentId: actor.agentId, kind: 'captain' }
    );
}
