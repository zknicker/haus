import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live } from '../runner-test-server.ts';
import { CodexAnswers } from './codex-answers.ts';
import { CodexItemEvents } from './codex-events.ts';
import { codexRig, eventsOf, responds, streamed } from './codex-stand-in.ts';

afterEach(drainCleanups);

function thinks(id: string, parts: readonly string[]) {
    return [
        { item: { id, summary: [], type: 'reasoning' }, type: 'response.output_item.added' },
        ...parts.flatMap((delta, index) => [
            {
                item_id: id,
                part: { text: '', type: 'summary_text' },
                summary_index: index,
                type: 'response.reasoning_summary_part.added',
            },
            {
                delta,
                item_id: id,
                summary_index: index,
                type: 'response.reasoning_summary_text.delta',
            },
        ]),
    ];
}

const created = { response: { id: 'resp_1' }, type: 'response.created' };

test('an answer that breaks off and is asked for again shows each thought once', async () => {
    let asked = 0;
    const rig = await codexRig({
        answer() {
            asked += 1;
            if (asked < 3) {
                return streamed([
                    created,
                    ...thinks(`rs_${asked}`, ['Read the test.', 'Run the test.', 'Fix']),
                ]);
            }
            return streamed([
                created,
                ...thinks('rs_3', ['Read the test.', 'Run the test.', 'Fix the bug.']),
                {
                    item: {
                        id: 'rs_3',
                        summary: [{ text: 'Read the test.', type: 'summary_text' }],
                        type: 'reasoning',
                    },
                    type: 'response.output_item.done',
                },
                { response: { id: 'resp_1' }, type: 'response.completed' },
            ]);
        },
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Fix it.', signal: live() });
    const events = await eventsOf(turn.events);

    expect(
        events.flatMap((event) => (event.type === 'reasoning-delta' ? [event.text.trim()] : []))
    ).toEqual(['Read the test.', 'Run the test.', 'Fix the bug.']);
    expect(asked).toBe(3);
});

test('a page the model opened reads as opening that page, and a search as a search', () => {
    const items = new CodexItemEvents(new CodexAnswers(null));
    const shown = [
        { action: { queries: ['herons'], type: 'search' }, query: 'herons' },
        { action: { type: 'openPage', url: 'https://birds.test/heron' }, query: '' },
        {
            action: { pattern: 'nest', type: 'findInPage', url: 'https://birds.test/heron' },
            query: '',
        },
    ].flatMap((search) =>
        items.of('item/completed', { item: { ...search, id: 'ws_1', type: 'webSearch' } })
    );

    expect(
        shown.flatMap((event) =>
            event.type === 'tool-call' ? [{ input: event.input, toolName: event.toolName }] : []
        )
    ).toEqual([
        { input: { query: 'herons' }, toolName: 'webSearch' },
        { input: { url: 'https://birds.test/heron' }, toolName: 'WebFetch' },
        { input: { url: 'https://birds.test/heron' }, toolName: 'WebFetch' },
    ]);
});

test('Haus never asks OpenAI for the faster tier that uses a plan up sooner', async () => {
    const rig = await codexRig({ answer: () => responds([]) });
    const session = await rig.open(undefined, { modelId: 'gpt-6-luna' });
    const turn = await session.startTurn({ prompt: 'Hello.', signal: live() });
    await eventsOf(turn.events);

    expect(rig.openAi.requests[0]?.body.model).toBe('gpt-6-luna');
    expect(rig.openAi.requests[0]?.body.service_tier).toBeUndefined();
});
