import { randomUUID } from 'node:crypto';
import type { RealtimeChanges, RealtimeMark } from '@haus/api';

const process = randomUUID();
const lastChanges = new Map<string, Map<string, number>>();
const topicsByStream = new Map<string, string>();
let sequence = 0;

export function noteRealtimeChange(topic: string, serverId: string) {
    sequence += 1;
    const changes = lastChanges.get(serverId) ?? new Map<string, number>();
    changes.set(topic, sequence);
    lastChanges.set(serverId, changes);
}

export function noteRealtimeStream(path: string, topic: string) {
    topicsByStream.set(path, topic);
}

export function readRealtimeMark() {
    return { process, sequence } satisfies RealtimeMark;
}

export function readRealtimeChanges(serverId: string) {
    const changes = lastChanges.get(serverId);
    return {
        process,
        streams: Object.fromEntries(
            [...topicsByStream].map(([path, topic]) => [path, changes?.get(topic) ?? 0])
        ),
    } satisfies RealtimeChanges;
}
