import { publishChatComposition } from '../../chats/composition-hub.ts';
import { createOpaqueId } from '../../postgres/opaque-id.ts';
import { memberUpdatedTopic, serverUpdatedTopic } from '../../realtime/topics.ts';
import type { RemovedServerMember } from '../../servers/remove-member.ts';

export function announceDeparture(departure: RemovedServerMember): void {
    for (const chatId of departure.departedChatIds) {
        publishChatComposition({
            actorUserId: departure.userId,
            chatId,
            compositionId: createOpaqueId('cmp'),
            emittedAt: new Date().toISOString(),
            serverId: departure.serverId,
            text: null,
        });
    }

    memberUpdatedTopic.announce({ memberId: departure.userId, serverId: departure.serverId });
    serverUpdatedTopic.announce({ serverId: departure.serverId });
}
