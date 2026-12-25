import type { TaskReasoningEffort, TaskStartInput } from '@haus/api';
import type { ComposerAttachment } from '../servers/chat/chat-draft-attachments.ts';

export interface HomeAsk {
    attachments: readonly ComposerAttachment[];
    captainId: null | string;
    computerId: null | string;
    model: string;
    projectChatId: string;
    reasoningEffort: null | TaskReasoningEffort;
    repo: { name: string; ref: null | string } | null;
    requestId: string;
    serverId: string;
    text: string;
}

export function planHomeTask(ask: HomeAsk, attachmentIds: string[]) {
    return {
        ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
        ...(ask.captainId ? { captainId: ask.captainId } : {}),
        ...(ask.computerId ? { computerId: ask.computerId } : {}),
        model: ask.model,
        projectId: ask.projectChatId,
        prompt: ask.text.trim(),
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
    return isHomeRefusal(error) ? error.message : homeSendFailedMessage;
}

export function isHomeRefusal(error: HomeSendError) {
    const code = error.data?.code;
    return code !== undefined && code !== 'INTERNAL_SERVER_ERROR';
}
