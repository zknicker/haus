import EventEmitter, { on } from 'node:events';
import type * as z from 'zod';
import { noteRealtimeChange } from './changes.ts';

export interface RealtimeTopic<Event> {
    announce(event: Event, options?: RealtimePrepareOptions): void;
    readonly name: string;
    prepare(event: Event, options?: RealtimePrepareOptions): PreparedRealtimeEvent<Event>;
    publish(prepared: PreparedRealtimeEvent<Event>): void;
    subscribe(signal?: AbortSignal): AsyncGenerator<RealtimeDelivery<Event>>;
}

export interface RealtimePrepareOptions {
    audienceUserId?: string;
}

export interface RealtimeDelivery<Event> {
    audienceUserId: string | null;
    event: Event;
}

export interface PreparedRealtimeEvent<Event = unknown> {
    readonly deliver: () => void;
    readonly delivery: RealtimeDelivery<Event>;
    readonly topic: string;
}

export function createTopic<Schema extends z.ZodType<{ serverId: string }>>(
    name: string,
    schema: Schema
) {
    type Event = z.output<Schema>;
    const emitter = new EventEmitter();
    emitter.setMaxListeners(0);

    const prepare = (event: Event, options?: RealtimePrepareOptions) => {
        const delivery: RealtimeDelivery<Event> = {
            audienceUserId: options?.audienceUserId ?? null,
            event: schema.parse(event),
        };
        return {
            deliver: () => {
                noteRealtimeChange(name, delivery.event.serverId);
                emitter.emit(name, delivery);
            },
            delivery,
            topic: name,
        } satisfies PreparedRealtimeEvent<Event>;
    };

    const topic: RealtimeTopic<Event> = {
        announce(event, options) {
            try {
                publishRealtime(prepare(event, options));
            } catch (error) {
                reportPublishFailure(name, error);
            }
        },
        name,
        prepare,
        publish(prepared) {
            publishRealtime(prepared);
        },
        async *subscribe(signal) {
            const iterator = signal ? on(emitter, name, { signal }) : on(emitter, name);
            for await (const [delivery] of iterator) {
                yield delivery as RealtimeDelivery<Event>;
            }
        },
    };
    return topic;
}

export type PreparedRealtimeEvents =
    | PreparedRealtimeEvent
    | null
    | undefined
    | readonly (PreparedRealtimeEvent | null | undefined)[];

export function publishRealtime(events: PreparedRealtimeEvents) {
    const list = Array.isArray(events) ? events : [events];
    for (const prepared of list as readonly (PreparedRealtimeEvent | null | undefined)[]) {
        if (!prepared) {
            continue;
        }
        try {
            prepared.deliver();
        } catch (error) {
            reportPublishFailure(prepared.topic, error);
        }
    }
}

function reportPublishFailure(topic: string, error: unknown) {
    console.error('[haus] realtime publish failed', {
        errorClass: error instanceof Error ? error.name : typeof error,
        topic,
    });
}
