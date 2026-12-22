import type { ChatMessage, TaskDetail, TaskTurnNotificationReason } from '@haus/api';
import { messagePreviewLine } from '../chats/message-preview-line.ts';
import { taskRoute } from '../servers/server-routes.ts';
import type { MessageNotificationText } from './message-notifier.ts';

export function taskTurnNotificationText(input: {
    message: Pick<ChatMessage, 'content'> | null;
    reason: TaskTurnNotificationReason;
    slug: string;
    task: Pick<TaskDetail, 'shortId' | 'title'>;
}) {
    const reply = input.message ? messagePreviewLine(input.message.content) : '';
    return {
        body: input.reason === 'task-failed' ? 'Run failed' : reply || 'Finished',
        path: taskRoute(input.slug, input.task.shortId),
        title: input.task.title,
    } satisfies MessageNotificationText;
}
