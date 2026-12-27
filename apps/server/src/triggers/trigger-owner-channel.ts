import { ChatLaneRefusalError } from '../chats/chat-lane-errors.ts';
import { readChatLane } from '../chats/chat-lane.ts';
import type { HausDatabase } from '../postgres/connection.ts';

export class TriggerOwnerOutsideChannelError extends ChatLaneRefusalError {
    constructor(input: { channel: string; handle: string }) {
        super(
            'POST_OUTSIDE_CHANNEL',
            `@${input.handle} isn’t in #${input.channel}, so this Trigger can’t wake it there. Add @${input.handle} to the channel first.`,
            `haus channel add "#${input.channel}" @${input.handle}, then enable the Trigger again.`
        );
        this.name = 'TriggerOwnerOutsideChannelError';
    }
}

export async function findChannelWithoutTriggerOwner(
    db: Pick<HausDatabase, 'select'>,
    trigger: { anchorChatId: string; ownerAgentId: string; serverId: string }
) {
    const lane = await readChatLane(db, {
        chatId: trigger.anchorChatId,
        serverId: trigger.serverId,
    });
    return lane?.kind === 'channel' && !lane.members.some(({ id }) => id === trigger.ownerAgentId)
        ? lane.name
        : null;
}
