import { and, desc, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatMessagesTable } from '../postgres/schema.ts';
import { readTaskParent, requireTaskChildCapacity, taskForAgent } from './task-descendants.ts';
import { TaskInvariantError, TaskRefusalError } from './task-errors.ts';
import { requireStartOrigin } from './task-origin.ts';
import type { StartCrewTaskInput, TaskStartRequest } from './task-start.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function resolveTaskStarter(
    tx: HausDatabase,
    input: StartCrewTaskInput,
    start: TaskStartRequest
) {
    const { serverId, agentId } = input;
    const [agent] = await tx
        .select({
            crewComputerId: agentsTable.crewComputerId,
            crewModel: agentsTable.crewModel,
            desiredModelId: agentsTable.desiredModelId,
            desiredRuntimeId: agentsTable.desiredRuntimeId,
            homeProjectId: agentsTable.homeProjectId,
            id: agentsTable.id,
            kind: agentsTable.kind,
        })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, serverId), eq(agentsTable.id, agentId)))
        .limit(1);
    if (!agent) {
        throw new TaskInvariantError('The starting agent no longer exists.');
    }
    if (agent.kind === 'captain') {
        if (!agent.homeProjectId) {
            throw new TaskInvariantError('You have no home Project to start a Task in.');
        }
        const origin = start.origin
            ? await requireStartOrigin(tx, { ...start.origin, serverId })
            : null;
        return {
            agent,
            captainId: agent.id,
            projectId: agent.homeProjectId,
            origin,
            repo: start.repo,
        };
    }
    const parent = await taskForAgent(tx, serverId, agentId);
    if (!parent?.chatId || !parent.computerId || parent.archivedAt) {
        throw denied('Only an active Task can start a child.');
    }
    if (
        start.machine ||
        start.issue ||
        (input.targetChatId && input.targetChatId !== parent.chatId)
    ) {
        throw denied(
            'Start a child with a brief in your own Task. It inherits your Machine. Keep Issue ownership here.'
        );
    }
    const ancestor = await readTaskParent(tx, parent);
    if (ancestor?.createdByAgentId && !ancestor.captainId) {
        throw denied('Two levels of child Tasks are already active. Finish the work here.');
    }
    await requireTaskChildCapacity(tx, { serverId, parentAgentId: agentId });
    const repo = childRepo(parent, start.repo);
    const origin = await childOrigin(tx, { serverId, chatId: parent.chatId }, start.origin);
    return {
        agent: { ...agent, crewComputerId: parent.computerId, crewModel: null },
        captainId: null,
        projectId: parent.projectId,
        origin,
        repo,
    };
}

async function childOrigin(
    tx: Reader,
    parent: { serverId: string; chatId: string },
    origin: TaskStartRequest['origin']
) {
    const [message] = await tx
        .select({ messageId: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, parent.serverId),
                eq(chatMessagesTable.chatId, parent.chatId),
                origin ? eq(chatMessagesTable.id, origin.messageId) : undefined
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(1);
    if (!message || (origin && origin.chatId !== parent.chatId)) {
        throw denied(
            'Start from a message in your Task. Post the plan there first if the chat is empty.'
        );
    }
    return { chatId: parent.chatId, messageId: message.messageId };
}

function denied(message: string) {
    return new TaskRefusalError('TASK_START_SCOPE', message);
}

function childRepo(
    parent: { repo: string | null; repoRef: string | null },
    requested: TaskStartRequest['repo']
) {
    if (!parent.repo) {
        return requested;
    }
    if (
        requested &&
        (requested.name !== parent.repo || (requested.ref && requested.ref !== parent.repoRef))
    ) {
        throw denied('Use the same repo and ref as your parent Task.');
    }
    return { name: parent.repo, ref: parent.repoRef };
}
