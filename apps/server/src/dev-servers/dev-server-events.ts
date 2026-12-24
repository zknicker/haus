import { devServersReportSchema } from '@haus/api';
import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { ComputerConnections } from '../computers/connections.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, tasksTable } from '../postgres/schema.ts';
import { devServersChangedTopic } from '../realtime/topics.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import type { DevServers } from './dev-servers.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function ingestDevServers(
    db: Reader,
    connections: Pick<ComputerConnections, 'devServers' | 'send'>,
    { computerId, frame, serverId }: { computerId: string; frame: unknown; serverId: string }
) {
    const parsed = devServersReportSchema.safeParse(frame);
    if (!parsed.success) {
        return false;
    }
    const { servers } = parsed.data;
    connections.devServers.report(serverId, computerId, servers);
    if (servers.length === 0) {
        return true;
    }
    const archived = await db
        .select({ agentId: agentsTable.id, generation: agentsTable.sessionGeneration })
        .from(tasksTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, tasksTable.serverId),
                eq(agentsTable.id, tasksTable.agentId)
            )
        )
        .where(
            and(
                eq(tasksTable.serverId, serverId),
                eq(tasksTable.computerId, computerId),
                isNotNull(tasksTable.archivedAt),
                inArray(
                    tasksTable.agentId,
                    servers.map(({ agentId }) => agentId)
                )
            )
        );
    for (const { agentId, generation } of archived) {
        connections.send(computerId, { agentId, generation, type: 'task-archive' });
    }
    return true;
}

export function installDevServerEvents(
    db: Reader,
    devServers: DevServers,
    postCommitWork: Pick<ServerPostCommitWork, 'run'>
) {
    return devServers.onChange(({ agentIds, serverId }) => {
        void postCommitWork.run('dev-servers.changed', async () => {
            const tasks = await db
                .select({ id: tasksTable.id })
                .from(tasksTable)
                .where(
                    and(eq(tasksTable.serverId, serverId), inArray(tasksTable.agentId, agentIds))
                );
            for (const { id } of tasks) {
                devServersChangedTopic.announce({ serverId, taskId: id });
            }
        });
    });
}
