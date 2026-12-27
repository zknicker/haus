import type { Chat, TaskDeliveryMode } from '@haus/api';
import type * as React from 'react';
import { useTaskDelivery } from '../../../hooks/tasks/task-delivery-preference.ts';
import { useStopTask } from '../../../hooks/tasks/use-stop-task.ts';
import { type ChatComposerHandle, ServerChatComposer } from './chat-composer.tsx';
import { chatDraftKey } from './chat-draft-store.ts';
import type { ChatInlineReplyTarget } from './chat-inline-reply.tsx';
import type { ChatComposerTarget } from './submit-chat-composer.ts';

export function ChatComposer(props: {
    autoFocus?: boolean;
    channel?: Chat;
    chatId: string;
    chatName: string;
    inlineReply?: ChatInlineReplyTarget | null;
    onInlineReplyCancel?: () => void;
    onInlineReplySent?: (messageId: string) => void;
    onSend?: () => void;
    pendingChatId?: string;
    placeholder?: string;
    ref?: React.Ref<ChatComposerHandle>;
    serverId: string;
    status?: React.ReactNode;
}) {
    const draftKey = chatDraftKey(props.serverId, props.chatId);

    return (
        <ServerChatComposer
            {...props}
            draftKey={draftKey}
            key={draftKey}
            target={{ chatId: props.chatId, kind: 'chat' }}
        />
    );
}

export function TaskComposer({
    agent,
    ...props
}: {
    agent: { activeRunId: string | null; id: string } | null;
    chatId: string;
    chatName: string;
    inlineReply?: ChatInlineReplyTarget | null;
    onInlineReplyCancel?: () => void;
    onInlineReplySent?: (messageId: string) => void;
    serverId: string;
    status?: React.ReactNode;
}) {
    const delivery = useTaskDelivery();
    const stopTask = useStopTask(props.serverId, agent?.id ?? null);
    const draftKey = chatDraftKey(props.serverId, props.chatId);

    return (
        <ServerChatComposer
            {...props}
            draftKey={draftKey}
            key={draftKey}
            pendingChatId={props.chatId}
            stop={
                agent?.activeRunId
                    ? { isStopping: stopTask.isStopping, onStop: stopTask.stop }
                    : null
            }
            target={taskChatTarget(props.chatId, delivery)}
        />
    );
}

export function taskChatTarget(chatId: string, delivery: TaskDeliveryMode) {
    const target: ChatComposerTarget = { chatId, delivery, kind: 'chat' };
    return target;
}
