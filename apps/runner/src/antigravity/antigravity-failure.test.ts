import { afterEach, expect, test } from 'bun:test';
import { drainCleanups } from '../runner-test-server.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { classifyFailure } from '../turn/turn-failure.ts';
import {
    antigravityRig,
    ask,
    calls,
    eventsOf,
    refuses,
    responds,
    says,
} from './antigravity-stand-in.ts';

afterEach(drainCleanups);

const quotaSpent = [
    {
        '@type': 'type.googleapis.com/google.rpc.QuotaFailure',
        violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel' }],
    },
    { '@type': 'type.googleapis.com/google.rpc.RetryInfo', retryDelay: '3600s' },
];

const posted = (events: readonly TurnEvent[]) =>
    events.flatMap((event) => (event.type === 'text-delta' ? [event.text] : []));

test.each<[string, () => Response, ReturnType<typeof classifyFailure>]>([
    [
        'a spent quota',
        () => refuses(429, 'RESOURCE_EXHAUSTED', 'You exceeded your current quota.', quotaSpent),
        { failureCode: 'rate-limited', failureKind: 'rate-limit' },
    ],
    [
        'a conversation too long for the model',
        () =>
            refuses(
                400,
                'INVALID_ARGUMENT',
                'The input token count exceeds the maximum number of tokens allowed (1048576).'
            ),
        { failureCode: 'context-too-large', failureKind: 'input' },
    ],
    [
        'a model Google withdrew',
        () => refuses(404, 'NOT_FOUND', 'models/gemini-4-neon is not found.'),
        { failureCode: 'model-unavailable', failureKind: 'configuration' },
    ],
])('%s is that failure, and nothing is posted', async (_name, answer, expected) => {
    const rig = await antigravityRig({ answer });
    const events = await ask(await rig.open(), 'Hello.');
    const last = events.at(-1);

    expect(last?.type === 'error' && classifyFailure(last.error)).toEqual(expected);
    expect(posted(events)).toEqual([]);
});

test('a refused API key is the connection’s failure', async () => {
    const rig = await antigravityRig({
        answer: () =>
            refuses(400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.'),
    });
    const events = await ask(await rig.open(), 'Hello.');

    expect(events.at(-1)).toMatchObject({
        category: 'access',
        title: 'Google refused the API key for Gemini. Replace it in Settings → Models.',
        type: 'session-failure',
    });
    expect(posted(events)).toEqual([]);
});

test('without a sign-in the session is refused as the connection’s failure, and frees its slot', async () => {
    const rig = await antigravityRig({ answer: () => says('Never.'), signedIn: false });

    expect(await rig.open().catch((error: unknown) => error)).toMatchObject({
        category: 'access',
        name: 'SessionFailureError',
    });
    expect(rig.harness.inUse).toBe(0);
    expect(rig.gemini.requests).toEqual([]);
});

test('a Google login that is gone asks to sign in again, and frees its slot', async () => {
    const rig = await antigravityRig({ answer: () => says('Never.') });
    const { connection } = rig.launch();
    const signedOut = {
        ...connection,
        credential: { kind: 'antigravity-login' as const, loginId: 'msi_gone' },
    };

    expect(
        await rig.open(undefined, { connection: signedOut }).catch((error: unknown) => error)
    ).toMatchObject({
        category: 'access',
        message: 'Google signed Gemini out. Sign in again in Settings → Models.',
    });
    expect(rig.harness.inUse).toBe(0);
});

test('an answer Google’s filter stops is a failure, not a message', async () => {
    const rig = await antigravityRig({ answer: () => filtered() });
    const events = await ask(await rig.open(), 'Hello.');

    expect(events.at(-1)?.type).toBe('error');
    expect(posted(events).join('')).not.toContain('⚠');
});

test('text of the model’s own that starts with a warning sign is still its answer', async () => {
    const rig = await antigravityRig({ answer: () => says('⚠ Error 429 is what your log shows.') });
    const events = await ask(await rig.open(), 'What broke?');

    expect(posted(events)).toEqual(['⚠ Error 429 is what your log shows.']);
    expect(events.at(-1)?.type).toBe('turn-finish');
});

test('a model that keeps answering with nothing fails instead of asking forever', async () => {
    const rig = await antigravityRig({ answer: () => responds([]) });
    const session = await rig.open();
    const events = await ask(session, 'Hello.');
    await session.destroy();

    expect(events.at(-1)).toMatchObject({
        error: expect.objectContaining({ message: 'Gemini kept answering with nothing.' }),
        type: 'error',
    });
    expect(rig.gemini.requests.length).toBeLessThan(40);
});

test('a process that dies mid-turn fails the turn, and the next one resumes the conversation', async () => {
    const running = Promise.withResolvers<void>();
    let calling = true;
    const rig = await antigravityRig({
        answer: () => (calling ? calls('bash', { command: 'sleep' }) : says('Back.')),
        tools: {
            bash(_id, _input, signal) {
                running.resolve();
                return new Promise((_resolve, reject) => {
                    signal.addEventListener('abort', () => reject(new Error('stopped')));
                });
            },
        },
    });
    const session = await rig.open();
    const { sessionId } = session;
    const turn = await session.startTurn({
        prompt: 'Sleep.',
        signal: new AbortController().signal,
    });
    const events = eventsOf(turn.events);
    await running.promise;
    await rig.harness.close();
    expect((await events).at(-1)?.type).toBe('error');
    await session.destroy();

    calling = false;
    const next = await rig.open(sessionId);
    expect(posted(await ask(next, 'Hello?'))).toEqual(['Back.']);
});

function filtered() {
    const body = {
        candidates: [{ content: { parts: [], role: 'model' }, finishReason: 'SAFETY', index: 0 }],
        usageMetadata: { candidatesTokenCount: 0, promptTokenCount: 100, totalTokenCount: 100 },
    };
    return new Response(`data: ${JSON.stringify(body)}\r\n\r\n`, {
        headers: { 'content-type': 'text/event-stream' },
    });
}
