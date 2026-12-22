import EventEmitter, { on } from 'node:events';
import {
    type ChatEngagementEndReason,
    type ChatEngagementEvent,
    chatEngagementEventSchema,
} from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { noteRealtimeChange, noteRealtimeStream } from '../realtime/changes.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { readActiveRunEngagements, readSettledRunEngagements } from './chat-engagement.ts';
import { onAgentLifecycle } from './lifecycle.ts';

const eventName = 'chat.engagement';
const emitter = new EventEmitter();
emitter.setMaxListeners(0);

const announced = new Map<string, Set<string>>();
const settledRuns = new Set<string>();
const settledRunMemory = 1000;

interface RunIdentity {
    agentId: string;
    runId: string;
    serverId: string;
}

export async function announceRunEngagements(db: HausDatabase, run: RunIdentity) {
    if (settledRuns.has(run.runId)) {
        return;
    }
    const engagements = await readActiveRunEngagements(db, run);
    if (settledRuns.has(run.runId)) {
        return;
    }
    const chats = announced.get(run.runId) ?? new Set<string>();
    announced.set(run.runId, chats);
    for (const engagement of engagements) {
        if (chats.has(engagement.chatId)) {
            continue;
        }
        chats.add(engagement.chatId);
        publish({
            agentId: run.agentId,
            chatId: engagement.chatId,
            runId: run.runId,
            serverId: run.serverId,
            type: 'chat.engagement.started',
        });
    }
}

export function endChatEngagement(run: RunIdentity, chatId: string) {
    const chats = announced.get(run.runId);
    if (!chats || chats.delete(chatId)) {
        publishEnded(run, chatId, 'sent');
    }
}

export function installChatEngagementProjector(
    db: HausDatabase,
    postCommitWork: Pick<ServerPostCommitWork, 'run'>
) {
    return onAgentLifecycle((event) => {
        if (event.phase !== 'settled') {
            return;
        }
        rememberSettled(event.runId);
        const chats = announced.get(event.runId) ?? new Set<string>();
        announced.delete(event.runId);
        const reason = event.outcome === 'completed' ? 'settled' : 'interrupted';
        void postCommitWork.run('chat.engagement.settle', async () => {
            for (const engagement of await readSettledRunEngagements(db, event)) {
                chats.add(engagement.chatId);
            }
            for (const chatId of chats) {
                publishEnded(event, chatId, reason);
            }
        });
    });
}

export async function* subscribeToChatEngagements(signal?: AbortSignal) {
    noteRealtimeStream('chat.onEngagement', eventName);
    const iterator = signal ? on(emitter, eventName, { signal }) : on(emitter, eventName);
    for await (const [event] of iterator) {
        yield chatEngagementEventSchema.parse(event);
    }
}

function publishEnded(event: RunIdentity, chatId: string, reason: ChatEngagementEndReason) {
    publish({
        agentId: event.agentId,
        chatId,
        reason,
        runId: event.runId,
        serverId: event.serverId,
        type: 'chat.engagement.ended',
    });
}

type EventInput = ChatEngagementEvent extends infer Event
    ? Event extends unknown
        ? Omit<Event, 'emittedAt'>
        : never
    : never;

function publish(input: EventInput) {
    const event = chatEngagementEventSchema.parse({
        ...input,
        emittedAt: new Date().toISOString(),
    });
    noteRealtimeChange(eventName, event.serverId);
    emitter.emit(eventName, event);
}

function rememberSettled(runId: string) {
    settledRuns.add(runId);
    if (settledRuns.size > settledRunMemory) {
        const oldest = settledRuns.values().next().value;
        if (oldest !== undefined) {
            settledRuns.delete(oldest);
        }
    }
}
