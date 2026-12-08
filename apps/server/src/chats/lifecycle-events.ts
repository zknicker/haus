import { chatLifecycleTopic } from '../realtime/topics.ts';

export type ChatLifecycleAction = 'archived' | 'created' | 'deleted' | 'unarchived' | 'updated';

export function prepareLifecycleEvent(
    input: { chatId: string; serverId: string },
    action: ChatLifecycleAction
) {
    return chatLifecycleTopic.prepare({
        action,
        chatId: input.chatId,
        serverId: input.serverId,
    });
}
