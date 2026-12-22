import type { TaskUpdatedEvent } from '@haus/api';
import { taskCreatedTopic, taskUpdatedTopic } from '../realtime/topics.ts';

interface TaskEventSubject {
    chatId: string | null;
    id: string;
    serverId: string;
    version: number;
}

export function prepareTaskCreatedEvent(task: TaskEventSubject) {
    return taskCreatedTopic.prepare(toEvent(task));
}

export function prepareTaskUpdatedEvent(task: TaskEventSubject) {
    return taskUpdatedTopic.prepare(toEvent(task));
}

export function prepareTaskPullRequestEvent(
    task: TaskEventSubject,
    { number, repository }: NonNullable<TaskUpdatedEvent['pullRequest']>
) {
    return taskUpdatedTopic.prepare({ ...toEvent(task), pullRequest: { number, repository } });
}

function toEvent(task: TaskEventSubject) {
    return {
        chatId: task.chatId,
        serverId: task.serverId,
        taskId: task.id,
        version: task.version,
    };
}
