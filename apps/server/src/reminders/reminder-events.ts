import type { HausDatabase } from '../postgres/connection.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { reminderUpdatedTopic } from '../realtime/topics.ts';
import { prepareTaskLinkEvents, readReminderTaskIds } from '../tasks/task-reference-links.ts';

export type ReminderEventAction = 'canceled' | 'fired' | 'scheduled' | 'snoozed' | 'updated';

interface ReminderEventInput {
    action: ReminderEventAction;
    ownerAgentId: string;
    reminderId: string;
    serverId: string;
}

export function prepareReminderEvent(input: ReminderEventInput) {
    return reminderUpdatedTopic.prepare({
        action: input.action,
        ownerAgentId: input.ownerAgentId,
        reminderId: input.reminderId,
        serverId: input.serverId,
    });
}

export async function prepareReminderEvents(
    db: Pick<HausDatabase, 'select'>,
    input: ReminderEventInput & { formerTaskIds?: readonly string[] }
): Promise<PreparedRealtimeEvent[]> {
    const { reminderId, serverId } = input;
    const taskIds = await readReminderTaskIds(db, { reminderIds: [reminderId], serverId });
    return [
        prepareReminderEvent(input),
        ...(await prepareTaskLinkEvents(db, {
            serverId,
            taskIds: [...(input.formerTaskIds ?? []), ...taskIds],
        })),
    ];
}
