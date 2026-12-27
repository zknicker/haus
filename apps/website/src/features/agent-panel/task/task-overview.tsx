import type { TaskDetail } from '@haus/api';
import { Button } from '@heroui/react';
import { useCompleteTask } from '../../../hooks/tasks/use-complete-task.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { PullRequestRows } from '../../tasks/work/pull-request-rows.tsx';
import { pendingTaskReminders, reminderLine } from '../../tasks/work/task-work-model.ts';
import { CaptainListGroup, useCaptainListCollapse } from '../captain-list.tsx';
import { BrowserRoutes } from '../live/browser-routes.tsx';
import { TaskContext } from './task-context.tsx';
import { TaskDevServers } from './task-dev-servers.tsx';
import { TaskFacts } from './task-facts.tsx';
import { TaskLinkedIssues } from './task-linked-issues.tsx';
import type { TaskPanelView } from './task-panel-model.ts';
import { TaskSetup } from './task-setup.tsx';

export function TaskOverview({
    onShow,
    server,
    task,
}: {
    onShow: (view: TaskPanelView) => void;
    server: ServerDetail;
    task: TaskDetail;
}) {
    return (
        <div className="flex min-w-0 flex-col gap-3">
            <TaskLinkedIssues server={server} taskId={task.id} />
            <TaskPullRequests task={task} />
            <TaskDevServers onOpen={(port) => onShow({ port, tab: 'app' })} task={task} />
            <TaskFacts server={server} task={task} />
            <TaskSetup task={task} />
            {task.agentId ? <BrowserRoutes agentId={task.agentId} server={server} /> : null}
            <TaskReminders task={task} />
            {!task.archivedAt && task.activity === 'idle' ? (
                <CompleteTaskButton task={task} />
            ) : null}
            <TaskContext agentId={task.agentId} serverId={server.id} />
        </div>
    );
}

function TaskPullRequests({ task }: { task: Pick<TaskDetail, 'pullRequests'> }) {
    const collapse = useCaptainListCollapse();
    if (task.pullRequests.length === 0) {
        return null;
    }
    return (
        <CaptainListGroup
            collapse={collapse}
            count={task.pullRequests.length}
            title="Pull requests"
        >
            <PullRequestRows readings={task.pullRequests} />
        </CaptainListGroup>
    );
}

function TaskReminders({ task }: { task: Pick<TaskDetail, 'reminders'> }) {
    const reminders = pendingTaskReminders(task.reminders);
    if (reminders.length === 0) {
        return null;
    }
    return (
        <CaptainListGroup count={reminders.length} title="Reminders">
            <ul aria-label="Reminders" className="text-muted flex flex-col gap-1 px-3 text-sm">
                {reminders.map((reminder) => (
                    <li key={reminder.reminderId} title={reminder.title}>
                        {reminderLine(reminder.setBy.displayName, reminder.nextFireAt)}
                    </li>
                ))}
            </ul>
        </CaptainListGroup>
    );
}

function CompleteTaskButton({ task }: { task: TaskDetail }) {
    const complete = useCompleteTask(task);
    return complete ? (
        <div className="px-2">
            <Button onPress={complete.submit} size="sm" variant="secondary">
                {complete.label}
            </Button>
        </div>
    ) : null;
}
