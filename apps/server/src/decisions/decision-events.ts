import type { DecisionChangedEvent } from '@haus/api';
import { decisionChangedTopic } from '../realtime/topics.ts';

export function prepareDecisionEvent(
    decision: {
        addresseeUserId: string;
        chatId: string;
        id: string;
        messageId: string;
        serverId: string;
    },
    change: DecisionChangedEvent['change']
) {
    return decisionChangedTopic.prepare({
        addresseeUserId: decision.addresseeUserId,
        change,
        chatId: decision.chatId,
        decisionId: decision.id,
        messageId: decision.messageId,
        serverId: decision.serverId,
    });
}
