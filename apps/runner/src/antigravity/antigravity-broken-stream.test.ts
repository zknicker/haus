import { afterEach, expect, test } from 'bun:test';
import { drainCleanups, live } from '../runner-test-server.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import {
    antigravityRig,
    ask,
    calls,
    eventsOf,
    type GeminiPart,
    inTurn,
    ran,
    says,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

const answer = 'I looked at the log. The cause is a full disk.';
const overloaded = { error: { code: 503, message: 'Overloaded.', status: 'UNAVAILABLE' } };
const tooLong = {
    error: {
        code: 400,
        message: 'The input token count exceeds the maximum number of tokens allowed (1048576).',
        status: 'INVALID_ARGUMENT',
    },
};

const posted = (events: readonly TurnEvent[]) =>
    events.flatMap((event) => (event.type === 'text-delta' ? [event.text] : []));

test('an answer that breaks off and is asked for again is posted once, whole', async () => {
    const rig = await antigravityRig({
        answer: inTurn(
            () => calls('bash', { command: 'cat log' }),
            () =>
                streams(
                    part({ text: 'The log first.', thought: true }),
                    part({ text: 'I looked at the log. ' }),
                    part({ text: 'The cause is' }),
                    overloaded
                ),
            () => says(answer)
        ),
        tools: { bash: () => ran('disk full') },
    });
    const events = await ask(await rig.open(), 'What broke?');

    expect(rig.gemini.requests).toHaveLength(3);
    expect(posted(events)).toEqual([answer]);
    expect(events.at(-1)?.type).toBe('turn-finish');
});

test('an answer that breaks off for good posts nothing and fails the turn', async () => {
    const rig = await antigravityRig({
        answer: () => streams(part({ text: 'I looked at the log. The cause is' }), tooLong),
    });
    const events = await ask(await rig.open(), 'What broke?');

    expect(posted(events)).toEqual([]);
    expect(events.at(-1)?.type).toBe('error');
});

test('a finished answer is posted when a message steered in during it brings another', async () => {
    const started = Promise.withResolvers<void>();
    const steered = Promise.withResolvers<void>();
    const rig = await antigravityRig({
        answer: inTurn(
            () =>
                new Response(async function* () {
                    yield line(part({ text: 'The disk ' }));
                    started.resolve();
                    await steered.promise;
                    yield line(part({ text: 'is full.' }, 'STOP'));
                }, eventStream),
            () => says('The word is heron.')
        ),
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'What broke?', signal: live() });
    const events = eventsOf(turn.events);
    await started.promise;
    await session.steer('And what is the word?');
    steered.resolve();

    expect(posted(await events)).toEqual(['The disk is full.', 'The word is heron.']);
});

const eventStream = { headers: { 'content-type': 'text/event-stream' } };

function streams(...chunks: readonly object[]) {
    return new Response(chunks.map(line).join(''), eventStream);
}

function line(chunk: object) {
    return `data: ${JSON.stringify(chunk)}\r\n\r\n`;
}

function part(content: GeminiPart, finishReason?: 'STOP') {
    return {
        candidates: [
            {
                content: { parts: [content], role: 'model' },
                index: 0,
                ...(finishReason ? { finishReason } : {}),
            },
        ],
        usageMetadata: { candidatesTokenCount: 5, promptTokenCount: 100, totalTokenCount: 105 },
    };
}
