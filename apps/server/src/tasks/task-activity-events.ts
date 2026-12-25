import { and, eq } from 'drizzle-orm';
import { onAgentLifecycle } from '../agent-delivery/lifecycle.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { tasksTable } from '../postgres/schema.ts';
import { publishRealtime } from '../realtime/topic.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { prepareTaskUpdatedEvent } from './task-events.ts';
import { prepareTurnFinishedEvent } from './task-turn-settled.ts';

export function installTaskActivityEvents(
    db: Pick<HausDatabase, 'select'>,
    postCommitWork: Pick<ServerPostCommitWork, 'run'>
) {
    const running = new Set<string>();
    return onAgentLifecycle((event) => {
        const settled = event.phase === 'settled';
        if (!settled && running.has(event.runId)) {
            return;
        }
        if (settled) {
            running.delete(event.runId);
        } else {
            running.add(event.runId);
        }
        void postCommitWork.run('task.activity.publish', async () => {
            const [task] = await db
                .select({
                    chatId: tasksTable.chatId,
                    id: tasksTable.id,
                    originMessageId: tasksTable.originMessageId,
                    serverId: tasksTable.serverId,
                    starterUserId: tasksTable.createdByUserId,
                    version: tasksTable.version,
                })
                .from(tasksTable)
                .where(
                    and(
                        eq(tasksTable.serverId, event.serverId),
                        eq(tasksTable.agentId, event.agentId)
                    )
                )
                .limit(1);
            if (!task) {
                return;
            }
            publishRealtime(prepareTaskUpdatedEvent(task));
            if (event.phase === 'settled' && event.outcome === 'completed') {
                publishRealtime(await prepareTurnFinishedEvent(db, task, event));
            }
        });
    });
}
