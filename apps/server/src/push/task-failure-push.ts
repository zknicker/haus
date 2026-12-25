import type { TaskTurnSettledEvent } from '@haus/api';
import { and, desc, eq } from 'drizzle-orm';
import { countUnreadInboxRows } from '../chats/unread-chat-count.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatMessagesTable, tasksTable } from '../postgres/schema.ts';
import { taskTurnSettledTopic } from '../realtime/topics.ts';
import { sendToDevices } from './push-delivery.ts';
import { readPushableMembers } from './push-devices.ts';
import { readPushMessage } from './push-message.ts';
import { buildPushPayload } from './push-payload.ts';
import type { PushQueue } from './push-queue.ts';
import type { PushSender } from './push-sender.ts';

export async function listenForTaskFailurePushes(
    db: HausDatabase,
    sender: PushSender,
    queue: PushQueue,
    options: { appOrigin: string; signal: AbortSignal }
) {
    try {
        for await (const { event } of taskTurnSettledTopic.subscribe(options.signal)) {
            if (event.outcome !== 'failed') {
                continue;
            }
            const queued = queue.enqueue(
                () =>
                    pushTaskFailure(db, sender, event, options).catch((error: unknown) => {
                        console.warn(
                            '[haus] iPhone push failed for a failed Task turn',
                            error instanceof Error ? error.name : 'unknown error'
                        );
                    }),
                0
            );
            if (!queued) {
                console.warn('[haus] iPhone push backlog full; dropped a failed Task turn push');
            }
        }
    } catch (error) {
        if (!options.signal.aborted) {
            console.error(
                '[haus] iPhone push stopped listening for failed Task turns',
                error instanceof Error ? error.message : 'unknown error'
            );
        }
    }
}

async function pushTaskFailure(
    db: HausDatabase,
    sender: PushSender,
    event: TaskTurnSettledEvent,
    options: { appOrigin: string }
) {
    const { chatId, runId, serverId, steererUserId } = event;
    if (!steererUserId || (await readPushableMembers(db, serverId, [steererUserId])).length === 0) {
        return;
    }
    const messageId = await readSteeringMessageId(db, { chatId, serverId, steererUserId });
    const message = messageId ? await readPushMessage(db, { chatId, messageId, serverId }) : null;
    const agent = await readTaskAgent(db, event);
    if (!(message && agent)) {
        return;
    }
    const payload = buildPushPayload(
        { ...message, ...agent, authorUserId: null, content: 'Run failed' },
        {
            appOrigin: options.appOrigin,
            badge: await countUnreadInboxRows(db, steererUserId),
            reason: 'reply',
            serverId,
        }
    );
    if (payload) {
        await sendToDevices(db, sender, steererUserId, { collapseId: runId, payload });
    }
}

async function readSteeringMessageId(
    db: Pick<HausDatabase, 'select'>,
    input: { chatId: string; serverId: string; steererUserId: string }
) {
    const [message] = await db
        .select({ id: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, input.serverId),
                eq(chatMessagesTable.chatId, input.chatId),
                eq(chatMessagesTable.authorUserId, input.steererUserId)
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(1);
    return message?.id ?? null;
}

async function readTaskAgent(
    db: Pick<HausDatabase, 'select'>,
    task: { serverId: string; taskId: string }
) {
    const [agent] = await db
        .select({
            authorAgentAvatarId: agentsTable.avatarId,
            authorAgentDisplayName: agentsTable.displayName,
            authorAgentId: agentsTable.id,
        })
        .from(tasksTable)
        .innerJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, tasksTable.serverId),
                eq(agentsTable.id, tasksTable.agentId)
            )
        )
        .where(and(eq(tasksTable.serverId, task.serverId), eq(tasksTable.id, task.taskId)))
        .limit(1);
    return agent ?? null;
}
