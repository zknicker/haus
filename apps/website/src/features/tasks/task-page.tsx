import type { TaskDetail } from '@haus/api';
import { EmptyState } from '@heroui-pro/react';
import { Button } from '@heroui/react';
import { Alert02Icon, Task01Icon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { useTask } from '../../hooks/tasks/use-task.ts';
import { TaskSidePanel } from '../agent-panel/task/task-panel.tsx';
import { useTaskPanel } from '../agent-panel/task/use-task-panel.ts';
import { PullRequestPanelContext } from '../pull-requests/pull-request-panel.ts';
import { useServerContext } from '../servers/server-context.ts';
import { tasksRoute } from '../servers/server-routes.ts';
import { PageColumn } from '../shell/page-column.tsx';
import { TaskConversation } from './conversation/task-conversation.tsx';
import { TaskHistoryDetails } from './details/task-history-details.tsx';
import { TaskPlaceLine } from './task-place-line.tsx';
import { TaskWorkPanel } from './work/task-work-panel.tsx';

export { TaskBandControls } from './task-band-controls.tsx';

export function TaskPage({ shortId }: { shortId: string }) {
    const { server } = useServerContext();
    const task = useTask(server.id, { shortId }).data;
    if (!task?.chatId) {
        return <TaskPlace shortId={shortId} />;
    }
    return (
        <TaskPullRequestPanel task={task}>
            <TaskPlace header={<TaskPlaceLine task={task} />} shortId={shortId}>
                <TaskSidePanel server={server} task={task} />
            </TaskPlace>
        </TaskPullRequestPanel>
    );
}

function TaskPullRequestPanel({ children, task }: { children: React.ReactNode; task: TaskDetail }) {
    const { show } = useTaskPanel(task);
    return (
        <PullRequestPanelContext
            value={(url) => {
                const own = task.pullRequests.some((reading) => reading.url === url);
                if (own) {
                    show({ tab: 'pull-request', url });
                }
                return own;
            }}
        >
            {children}
        </PullRequestPanelContext>
    );
}

export function TaskPlace({
    children,
    header,
    shortId,
}: {
    children?: React.ReactNode;
    header?: React.ReactNode;
    shortId: string;
}) {
    const { server } = useServerContext();
    const task = useTask(server.id, { shortId });

    if (task.error?.data?.code === 'NOT_FOUND') {
        return <TaskUnavailable title="Task not found" />;
    }
    if (task.data) {
        const parentTask = task.data.parentTask ?? null;
        return task.data.chatId ? (
            <div className="relative flex min-h-0 flex-1" key={task.data.id}>
                <TaskConversation
                    shortId={shortId}
                    agent={
                        task.data.agentId
                            ? {
                                  activeRunId: task.data.activeRunId,
                                  computerId: task.data.computerId,
                                  id: task.data.agentId,
                                  model: task.data.model,
                              }
                            : null
                    }
                    captainId={task.data.captainId}
                    chatId={task.data.chatId}
                    createdBy={task.data.createdBy}
                    header={header}
                    taskId={task.data.id}
                    origin={task.data.origin}
                    parentTask={parentTask}
                    title={task.data.title}
                />
                {children}
            </div>
        ) : (
            <TaskHistoryView key={task.data.id} task={task.data} />
        );
    }
    return task.error ? <TaskUnavailable title="Task unavailable" /> : null;
}

function TaskHistoryView({ task }: { task: TaskDetail }) {
    return (
        <div className="min-h-0 flex-1 overflow-y-auto" data-page-scroll="">
            <PageColumn>
                <TaskHistoryDetails task={task} />
                <TaskWorkPanel task={task} />
            </PageColumn>
        </div>
    );
}

function TaskUnavailable({ title }: { title: string }) {
    const { server } = useServerContext();
    const navigate = useNavigate();
    return (
        <EmptyState className="flex-1">
            <EmptyState.Header>
                <EmptyState.Media variant="icon">
                    <Icon
                        aria-hidden="true"
                        icon={title === 'Task not found' ? Task01Icon : Alert02Icon}
                    />
                </EmptyState.Media>
                <EmptyState.Title>{title}</EmptyState.Title>
                <EmptyState.Description>The address may be wrong.</EmptyState.Description>
            </EmptyState.Header>
            <EmptyState.Content>
                <Button
                    onPress={() => navigate(tasksRoute(server.slug))}
                    size="sm"
                    variant="secondary"
                >
                    Back to Tasks
                </Button>
            </EmptyState.Content>
        </EmptyState>
    );
}
