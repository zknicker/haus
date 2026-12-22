import { taskWorkspaceChangedSchema } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { onAgentLifecycle } from '../agent-delivery/lifecycle.ts';
import type { ComputerConnections } from '../computers/connections.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, tasksTable } from '../postgres/schema.ts';
import { taskWorkspaceChangedTopic } from '../realtime/topics.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function ingestTaskWorkspaceChanged(
    db: Reader,
    connections: Pick<ComputerConnections, 'send'>,
    input: { computerId: string; frame: unknown; serverId: string }
) {
    const parsed = taskWorkspaceChangedSchema.safeParse(input.frame);
    if (!parsed.success) {
        return false;
    }
    const { agentId } = parsed.data;
    const task = await readAgentTask(db, { agentId, serverId: input.serverId });
    if (task?.computerId !== input.computerId) {
        return true;
    }
    taskWorkspaceChangedTopic.announce({ serverId: input.serverId, taskId: task.id });
    if (task.archivedAt) {
        connections.send(input.computerId, {
            agentId,
            generation: task.generation,
            type: 'task-archive',
        });
    }
    return true;
}

export function installTurnSettledWorkspaceEvents(
    db: Reader,
    postCommitWork: Pick<ServerPostCommitWork, 'run'>
) {
    return onAgentLifecycle(({ agentId, phase, serverId }) => {
        if (phase !== 'settled') {
            return;
        }
        void postCommitWork.run('task-workspace.turn-settled', async () => {
            const task = await readAgentTask(db, { agentId, serverId });
            if (task) {
                taskWorkspaceChangedTopic.announce({ serverId, taskId: task.id });
            }
        });
    });
}

async function readAgentTask(db: Reader, input: { agentId: string; serverId: string }) {
    const [task] = await db
        .select({
            archivedAt: tasksTable.archivedAt,
            computerId: tasksTable.computerId,
            generation: agentsTable.sessionGeneration,
            id: tasksTable.id,
        })
        .from(tasksTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, tasksTable.serverId),
                eq(agentsTable.id, tasksTable.agentId)
            )
        )
        .where(and(eq(tasksTable.serverId, input.serverId), eq(tasksTable.agentId, input.agentId)))
        .limit(1);
    return task ?? null;
}
