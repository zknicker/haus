import { and, eq, inArray } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { tasksTable } from '../postgres/schema.ts';
import type { RealtimeTopic } from '../realtime/topic.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import type { AgentReports } from './agent-reports.ts';

export function announceAgentReports<Item extends { agentId: string }>(
    db: Pick<HausDatabase, 'select'>,
    reports: AgentReports<Item>,
    topic: Pick<RealtimeTopic<{ serverId: string; taskId: string }>, 'announce' | 'name'>,
    postCommitWork: Pick<ServerPostCommitWork, 'run'>
) {
    return reports.onChange(({ agentIds, serverId }) => {
        void postCommitWork.run(topic.name, async () => {
            const tasks = await db
                .select({ id: tasksTable.id })
                .from(tasksTable)
                .where(
                    and(eq(tasksTable.serverId, serverId), inArray(tasksTable.agentId, agentIds))
                );
            for (const { id } of tasks) {
                topic.announce({ serverId, taskId: id });
            }
        });
    });
}
