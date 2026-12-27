import type { TaskDetail } from '@haus/api';
import { useSetTaskFollow } from '../../hooks/tasks/use-set-task-follow.ts';
import { useTask } from '../../hooks/tasks/use-task.ts';
import { TaskPanelToggle } from '../agent-panel/agent-panel-toggle.tsx';
import { HeaderNotificationButton } from '../page-header/header-notification-button.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { TaskMenu } from './task-menu.tsx';
import { TaskWorkButton } from './task-work-button.tsx';

export function TaskBandControls({ shortId }: { shortId: string }) {
    const { server } = useServerContext();
    const task = useTask(server.id, { shortId }).data;
    if (!task) {
        return null;
    }
    return (
        <>
            {task.chatId ? <TaskWorkButton task={task} /> : null}
            {task.chatId ? <FollowButton task={task} /> : null}
            <TaskMenu task={task} />
            {task.chatId ? <TaskPanelToggle task={task} /> : null}
        </>
    );
}

function FollowButton({ task }: { task: Pick<TaskDetail, 'followed' | 'id' | 'serverId'> }) {
    const setFollowed = useSetTaskFollow(task);
    return (
        <HeaderNotificationButton
            active={task.followed}
            label={task.followed ? 'Stop following task' : 'Follow task'}
            onPress={() => setFollowed(!task.followed)}
        />
    );
}
