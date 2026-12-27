import {
    type ChatMessage,
    type Task,
    type TaskActor,
    taskBriefNonce,
    type TaskOrigin,
} from '@haus/api';
import * as React from 'react';
import { TaskOrchestration } from './task-orchestration.tsx';

export function useTaskOpening({
    captainId,
    createdBy,
    entries,
    hasOlderHistory,
    origin,
    parentTask,
    taskId,
}: {
    captainId: string | null;
    createdBy: TaskActor;
    entries: readonly Pick<ChatMessage, 'author' | 'id' | 'nonce'>[] | undefined;
    hasOlderHistory: boolean;
    origin: TaskOrigin | null;
    parentTask: Task['parentTask'];
    taskId: string;
}) {
    const first = hasOlderHistory ? undefined : entries?.[0];
    const starterId = createdBy.kind === 'agent' ? createdBy.agentId : null;
    const briefId =
        starterId &&
        first?.author.kind === 'agent' &&
        first.author.agentId === starterId &&
        first.nonce === taskBriefNonce(taskId)
            ? first.id
            : null;
    const taskBrief = React.useMemo(
        () => (briefId ? { messageId: briefId, origin, parentTask, taskId } : undefined),
        [briefId, origin, parentTask, taskId]
    );
    const orchestration =
        captainId && starterId && !hasOlderHistory && !taskBrief ? (
            <div className="px-(--transcript-bubble-padding-inline) pt-6 empty:hidden">
                <TaskOrchestration captainId={captainId} origin={origin} taskId={taskId} />
            </div>
        ) : null;
    return { orchestration, taskBrief };
}
