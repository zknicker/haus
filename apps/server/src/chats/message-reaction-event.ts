import { messageReactionUpdatedTopic } from '../realtime/topics.ts';

export function prepareMessageReactionEvent(input: {
    chatId: string;
    messageId: string;
    serverId: string;
}) {
    return messageReactionUpdatedTopic.prepare({
        chatId: input.chatId,
        messageId: input.messageId,
        serverId: input.serverId,
    });
}
