import { expect, test } from 'bun:test';
import * as z from 'zod';
import { readRealtimeChanges, readRealtimeMark } from './changes.ts';
import { streamTopic } from './stream-topic.ts';
import { createTopic } from './topic.ts';

const noteSchema = z.object({ serverId: z.string() }).strict();

function openStream(path: string, topic: ReturnType<typeof createTopic<typeof noteSchema>>) {
    const closing = new AbortController();
    const stream = streamTopic({
        access: async () => null,
        path,
        serverId: 'srv_one',
        signal: closing.signal,
        topic,
        viewerId: null,
    });
    return { close: () => closing.abort(), next: stream.next() };
}

test('a change after a read began and before its stream opened is newer than the read', () => {
    const topic = createTopic('test.missed', noteSchema);
    const read = readRealtimeMark();

    topic.announce({ serverId: 'srv_one' });
    const stream = openStream('test.onMissed', topic);

    const changes = readRealtimeChanges('srv_one');
    expect(changes.process).toBe(read.process);
    expect(changes.streams['test.onMissed']).toBeGreaterThan(read.sequence);
    stream.close();
});

test('a change before the read, on another topic, or in another Server leaves the read current', () => {
    const topic = createTopic('test.quiet', noteSchema);
    const noisy = createTopic('test.noisy', noteSchema);
    topic.announce({ serverId: 'srv_one' });
    const read = readRealtimeMark();

    topic.announce({ serverId: 'srv_two' });
    noisy.announce({ serverId: 'srv_one' });
    const stream = openStream('test.onQuiet', topic);

    expect(readRealtimeChanges('srv_one').streams['test.onQuiet']).toBeLessThanOrEqual(
        read.sequence
    );
    stream.close();
});

test('a stream that never opened is not named, so its reads cannot be taken as current', () => {
    createTopic('test.closed', noteSchema).announce({ serverId: 'srv_one' });

    expect(readRealtimeChanges('srv_one').streams['test.onClosed']).toBeUndefined();
});
