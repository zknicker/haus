import type { TaskReasoningEffort, TaskStartInput } from '@haus/api';

export interface HomeAsk {
    computerId: null | string;
    model: string;
    projectChatId: string;
    reasoningEffort: null | TaskReasoningEffort;
    repo: { name: string; ref: null | string } | null;
    requestId: string;
    serverId: string;
    text: string;
}

export function planHomeTask(ask: HomeAsk) {
    const prompt = ask.text.trim();
    if (prompt.length === 0) {
        return null;
    }
    return {
        ...(ask.computerId ? { computerId: ask.computerId } : {}),
        model: ask.model,
        projectId: ask.projectChatId,
        prompt,
        ...(ask.reasoningEffort ? { reasoningEffort: ask.reasoningEffort } : {}),
        ...(ask.repo ? { repo: ask.repo.name } : {}),
        ...(ask.repo?.ref ? { ref: ask.repo.ref } : {}),
        requestId: ask.requestId,
        serverId: ask.serverId,
    } satisfies TaskStartInput;
}

export const homeSendFailedMessage = "Couldn't start the task. Try again.";

interface HomeSendError {
    data?: { code?: string } | null;
    message: string;
}

export function homeSendErrorMessage(error: HomeSendError) {
    const code = error.data?.code;
    if (code === undefined || code === 'INTERNAL_SERVER_ERROR') {
        return homeSendFailedMessage;
    }
    return error.message;
}
