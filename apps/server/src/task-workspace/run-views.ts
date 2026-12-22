import type { WorkspaceRun, WorkspaceRunView } from '@haus/api';
import { and, eq, inArray } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, tasksTable } from '../postgres/schema.ts';
import type { WorkspaceAccess } from './workspace-access.ts';

export async function toRunViews(
    db: Pick<HausDatabase, 'select'>,
    viewer: Pick<WorkspaceAccess, 'serverId' | 'userId'>,
    runs: readonly WorkspaceRun[]
) {
    const holderIds = [...new Set(runs.flatMap((run) => run.portTaken?.holder?.agentId ?? []))];
    const tasks =
        holderIds.length === 0
            ? []
            : await db
                  .select({
                      agentId: tasksTable.agentId,
                      shortId: tasksTable.shortId,
                      taskId: tasksTable.id,
                      title: tasksTable.title,
                  })
                  .from(tasksTable)
                  .innerJoin(
                      chatsTable,
                      and(
                          eq(chatsTable.serverId, tasksTable.serverId),
                          eq(chatsTable.id, tasksTable.chatId)
                      )
                  )
                  .where(
                      and(
                          eq(tasksTable.serverId, viewer.serverId),
                          inArray(tasksTable.agentId, holderIds),
                          visibleChats(viewer.userId)
                      )
                  );
    const holderOf = ({ agentId, ...process }: PortHolder) => {
        const task = tasks.find((candidate) => candidate.agentId === agentId);
        return task
            ? {
                  kind: 'task' as const,
                  shortId: task.shortId,
                  taskId: task.taskId,
                  title: task.title,
              }
            : { ...process, kind: 'process' as const };
    };
    return runs.map(
        (run) =>
            ({
                ...run,
                portTaken: run.portTaken && {
                    holder: run.portTaken.holder && holderOf(run.portTaken.holder),
                    port: run.portTaken.port,
                },
            }) satisfies WorkspaceRunView
    );
}

type PortHolder = NonNullable<NonNullable<WorkspaceRun['portTaken']>['holder']>;
