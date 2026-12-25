import type { MessageCreatedEvent } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { messageCreatedTopic } from '../realtime/topics.ts';
import { listenForIssuePushes } from './issue-push.ts';
import { sendToDevices } from './push-delivery.ts';
import { buildPushPayload } from './push-payload.ts';
import { createPushQueue } from './push-queue.ts';
import { readPushRecipients } from './push-recipients.ts';
import type { PushSender } from './push-sender.ts';
import { listenForTaskFailurePushes } from './task-failure-push.ts';

export interface MessagePush {
    close(): Promise<void>;
}

export interface MessagePushOptions {
    appOrigin: string;
    readGraceMs?: number;
}

export const pushReadGraceMs = 4000;

const rememberedMessages = 1000;
const pushConcurrency = 4;
const pushBacklog = 1000;

export function startMessagePush(
    db: HausDatabase,
    sender: PushSender,
    options: MessagePushOptions
) {
    const abort = new AbortController();
    const queue = createPushQueue({ concurrency: pushConcurrency, maxBacklog: pushBacklog });
    const seen = new Set<string>();

    const track = (event: MessageCreatedEvent) => {
        const announcement = `${event.messageId}:${event.progress}`;
        if (seen.has(announcement)) {
            return;
        }
        seen.add(announcement);
        if (seen.size > rememberedMessages) {
            seen.delete(seen.values().next().value as string);
        }
        const queued = queue.enqueue(
            () =>
                pushMessage(db, sender, event, options).catch((error: unknown) => {
                    console.warn(
                        '[haus] iPhone push failed for a message',
                        error instanceof Error ? error.name : 'unknown error'
                    );
                }),
            options.readGraceMs ?? pushReadGraceMs
        );
        if (!queued) {
            console.warn('[haus] iPhone push backlog full; dropped a message push');
        }
    };

    const listening = (async () => {
        try {
            for await (const { event } of messageCreatedTopic.subscribe(abort.signal)) {
                track(event);
            }
        } catch (error) {
            if (!abort.signal.aborted) {
                console.error(
                    '[haus] iPhone push stopped listening for messages',
                    error instanceof Error ? error.message : 'unknown error'
                );
            }
        }
    })();
    const listeningForIssues = listenForIssuePushes(db, sender, queue, {
        readGraceMs: options.readGraceMs ?? pushReadGraceMs,
        signal: abort.signal,
    });
    const listeningForTaskFailures = listenForTaskFailurePushes(db, sender, queue, {
        appOrigin: options.appOrigin,
        signal: abort.signal,
    });

    return {
        async close() {
            abort.abort();
            await listening;
            await listeningForIssues;
            await listeningForTaskFailures;
            await queue.drain();
            await sender.close();
        },
    } satisfies MessagePush;
}

export async function pushMessage(
    db: HausDatabase,
    sender: PushSender,
    event: MessageCreatedEvent,
    options: MessagePushOptions
) {
    const read = await readPushRecipients(db, event);
    if (!read) {
        return;
    }
    for (const recipient of read.recipients) {
        const payload = buildPushPayload(read.message, {
            appOrigin: options.appOrigin,
            badge: recipient.badge,
            reason: recipient.reason,
            serverId: event.serverId,
        });
        if (!payload) {
            console.warn(
                '[haus] iPhone push skipped a message with no resolvable author or Channel'
            );
            continue;
        }
        await sendToDevices(db, sender, recipient.userId, {
            collapseId: event.messageId,
            payload,
        });
    }
}
