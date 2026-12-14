import type { Task } from '@haus/api';
import { requestMessageReveal } from '../servers/use-pending-message-reveal.ts';
import { useOpenTaskReference } from './use-open-task-reference.ts';

export function useTaskParent(
    serverId: string,
    task: Pick<Task, 'origin' | 'parentTask'> | undefined
) {
    const parent = task?.parentTask;
    const origin = task?.origin;
    const openTask = useOpenTaskReference(serverId);
    if (!parent) {
        return null;
    }
    return {
        label: parent.title,
        onPress: () => {
            if (origin && parent.originSequence !== null) {
                requestMessageReveal(origin.chatId, {
                    id: origin.messageId,
                    sequence: parent.originSequence,
                });
            }
            void openTask({ shortId: parent.shortId, taskId: parent.id });
        },
    };
}
