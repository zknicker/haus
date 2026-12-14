import type * as React from 'react';
import { LoadingMark } from '../../components/ui/loading-mark.tsx';
import { useChatNavigationEntry } from '../../hooks/servers/use-chats.ts';
import { useActiveTask } from '../../hooks/tasks/use-active-task.ts';
import {
    ReferencePreviewHeader,
    ReferencePreviewText,
} from '../mentions/reference-preview-header.tsx';
import { SidebarHoverCard } from '../shell/sidebar-hover-card.tsx';
import { TaskStateDisc } from '../tasks/task-state-disc.tsx';
import { taskStateOf } from '../tasks/task-state.ts';
import { useMachineLabels, useModelLabels } from '../tasks/use-task-facts.ts';

export function TaskRowHoverCard({
    children,
    serverId,
    taskId,
    title,
}: {
    children: React.ReactNode;
    serverId: string;
    taskId: string;
    title: string;
}) {
    return (
        <SidebarHoverCard
            className="w-80 max-w-[calc(100vw-1.5rem)]"
            content={<TaskRowHoverCardContent serverId={serverId} taskId={taskId} />}
            label={title}
            triggerClassName="flex min-w-0 flex-1 items-center gap-3"
        >
            {children}
        </SidebarHoverCard>
    );
}

function TaskRowHoverCardContent({ serverId, taskId }: { serverId: string; taskId: string }) {
    const task = useActiveTask(serverId, taskId);
    const project = useChatNavigationEntry(serverId, task?.projectId ?? '');
    const machines = useMachineLabels(serverId);
    const models = useModelLabels(serverId);
    if (!task) {
        return null;
    }
    const facts = [
        project?.name ?? null,
        task.computerId ? (machines.get(task.computerId) ?? null) : null,
        task.model ? (models.get(task.model) ?? task.model) : null,
    ].filter((fact) => fact !== null);
    return (
        <ReferencePreviewHeader
            mark={
                task.activity === 'working' ? (
                    <LoadingMark aria-label="Working" />
                ) : (
                    <TaskStateDisc state={taskStateOf(task)} />
                )
            }
            meta={task.shortId}
            title={task.title}
        >
            {facts.length > 0 ? (
                <ReferencePreviewText>{facts.join(' · ')}</ReferencePreviewText>
            ) : null}
        </ReferencePreviewHeader>
    );
}
