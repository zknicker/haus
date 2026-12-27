import { useTask } from '../../hooks/tasks/use-task.ts';
import { TaskPanelToggle } from '../agent-panel/agent-panel-toggle.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { TaskConversationActions } from './task-conversation-actions.tsx';
import { TaskMenu } from './task-menu.tsx';

export function TaskBandControls({ shortId }: { shortId: string }) {
    const { server } = useServerContext();
    const task = useTask(server.id, { shortId }).data;
    if (!task) {
        return null;
    }
    return (
        <>
            <TaskMenu task={task}>
                {task.chatId ? <TaskConversationActions task={task} /> : null}
            </TaskMenu>
            {task.chatId ? <TaskPanelToggle task={task} /> : null}
        </>
    );
}
