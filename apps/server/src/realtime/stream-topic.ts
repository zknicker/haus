import { TRPCError } from '@trpc/server';
import { noteRealtimeStream } from './changes.ts';
import { RealtimeRefusalError } from './refusal.ts';
import type { RealtimeTopic } from './topic.ts';

export interface TopicStreamOptions<Event extends { serverId: string }, Viewer> {
    access(): Promise<Viewer>;
    deliver?: (viewer: Viewer, event: Event) => Promise<boolean>;
    path: string;
    serverId: string;
    signal: AbortSignal | undefined;
    topic: RealtimeTopic<Event>;
    viewerId: string | null;
}

export async function* streamTopic<Event extends { serverId: string }, Viewer>(
    options: TopicStreamOptions<Event, Viewer>
) {
    const { access, deliver, path, serverId, signal, topic, viewerId } = options;
    noteRealtimeStream(path, topic.name);
    try {
        for await (const { audienceUserId, event } of topic.subscribe(signal)) {
            if (event.serverId !== serverId) {
                continue;
            }
            if (audienceUserId !== null && audienceUserId !== viewerId) {
                continue;
            }
            const viewer = await access();
            if (!deliver || (await deliver(viewer, event))) {
                yield event;
            }
        }
    } catch (error) {
        if (error instanceof RealtimeRefusalError) {
            throw error;
        }
        if (signal?.aborted) {
            return;
        }
        throw streamFailure(path, error);
    }
}

function streamFailure(path: string, error: unknown) {
    console.error('[haus] realtime stream failed', {
        code: error instanceof TRPCError ? error.code : 'INTERNAL_SERVER_ERROR',
        errorClass: error instanceof Error ? error.name : typeof error,
        path,
    });
    return new TRPCError({
        cause: error,
        code: 'INTERNAL_SERVER_ERROR',
        message: 'The realtime stream failed.',
    });
}
