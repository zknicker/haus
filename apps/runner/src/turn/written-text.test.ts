import { expect, test } from 'bun:test';
import type { TurnEvent } from './turn-event.ts';
import { postWrittenText } from './written-text.ts';

async function* stream(events: readonly TurnEvent[]) {
    yield* events;
}

const call: TurnEvent = { input: {}, toolCallId: 'c1', toolName: 'bash', type: 'tool-call' };

test('each finished block is posted before the step after it, and every event passes on', async () => {
    const events: TurnEvent[] = [
        { id: 'a', text: 'Reading the ', type: 'text-delta' },
        { id: 'a', text: 'script.', type: 'text-delta' },
        { id: 'a', type: 'text-end' },
        call,
        { id: 'b', text: 'Fixed.', type: 'text-delta' },
        { id: 'b', type: 'text-end' },
    ];
    const order: string[] = [];
    const seen: TurnEvent[] = [];
    for await (const event of postWrittenText(stream(events), async (_id, text) => {
        await Promise.resolve();
        order.push(text);
    })) {
        seen.push(event);
        if (event.type === 'tool-call') {
            order.push('step');
        }
    }

    expect(order).toEqual(['Reading the script.', 'step', 'Fixed.']);
    expect(seen).toEqual(events);
});

test('blank text and text a stopped turn never finished are not posted', async () => {
    const posted: string[] = [];
    for await (const _event of postWrittenText(
        stream([
            { id: 'a', text: ' \n', type: 'text-delta' },
            { id: 'a', type: 'text-end' },
            { id: 'b', text: 'Half a sen', type: 'text-delta' },
            { type: 'abort' },
        ]),
        async (_id, text) => {
            posted.push(text);
        }
    )) {
        continue;
    }

    expect(posted).toEqual([]);
});

test('text that cannot be posted fails the turn and lets the rest of it run', async () => {
    const error = new Error('The Server answered HTTP 503.');
    const seen: TurnEvent[] = [];
    for await (const event of postWrittenText(
        stream([
            { id: 'a', text: 'Done.', type: 'text-delta' },
            { id: 'a', type: 'text-end' },
            call,
        ]),
        () => Promise.reject(error)
    )) {
        seen.push(event);
    }

    expect(seen.slice(1)).toEqual([{ error, type: 'error' }, { id: 'a', type: 'text-end' }, call]);
});
