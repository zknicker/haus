import { afterEach, expect, jest, test } from 'bun:test';
import { cleanups, drainCleanups, live } from '../runner-test-server.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { classifyFailure, type FailureFields } from '../turn/turn-failure.ts';
import { CodexFailures, outageBoundMs } from './codex-failure.ts';
import type { CodexError } from './codex-messages.ts';
import {
    calls,
    codexRig,
    eventsOf,
    failsWith,
    inTurn,
    refusesHistory,
    responds,
    says,
} from './codex-stand-in.ts';

afterEach(drainCleanups);

function meaningOf(event: TurnEvent | undefined) {
    return event?.type === 'error' ? classifyFailure(event.error) : null;
}

async function failureOf(rig: Awaited<ReturnType<typeof codexRig>>) {
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Hello.', signal: live() });
    return meaningOf((await eventsOf(turn.events)).at(-1));
}

const waits: FailureFields = { failureCode: 'rate-limited', failureKind: 'rate-limit' };
const needsPerson: FailureFields = { failureCode: 'provider-error', failureKind: 'unknown' };
const unreachable: FailureFields = {
    failureCode: 'provider-unavailable',
    failureKind: 'transport',
};

test.each([
    'usage_not_included',
    'api_key_spend_limit_exceeded',
    'project_spend_limit_exceeded',
    'organization_spend_limit_exceeded',
])('%s from OpenAI pauses the Agent after a few tries, so a person hears of it', async (code) => {
    expect(await failureOf(await codexRig({ answer: failsWith(code) }))).toEqual(needsPerson);
});

test.each([
    'insufficient_quota',
    'credit_balance_exhausted',
    'server_is_overloaded',
    'policy_capacity_unavailable',
])('%s from OpenAI makes the Agent wait, not pause', async (code) => {
    expect(await failureOf(await codexRig({ answer: failsWith(code) }))).toEqual(waits);
});

const reported: [string, CodexError['codexErrorInfo'], FailureFields][] = [
    ['rateLimitExceeded', 'rateLimitExceeded', waits],
    ['flexUnavailable', 'flexUnavailable', waits],
    ['gatewaySpendLimitExceeded', 'gatewaySpendLimitExceeded', needsPerson],
    ['a 429', { responseTooManyFailedAttempts: { httpStatusCode: 429 } }, waits],
    ['high demand', 'internalServerError', unreachable],
    ['a 503', { httpConnectionFailed: { httpStatusCode: 503 } }, unreachable],
    ['no connection', { httpConnectionFailed: { httpStatusCode: null } }, unreachable],
    [
        'an unknown model',
        'modelNotFound',
        { failureCode: 'model-unavailable', failureKind: 'configuration' },
    ],
    ['a bad request', 'badRequest', needsPerson],
];

test.each(reported)('%s keeps its own meaning', (_name, codexErrorInfo, expected) => {
    const event = new CodexFailures(() => undefined, null).of(
        { codexErrorInfo, message: 'It broke.' },
        null
    );

    expect(meaningOf(event)).toEqual(expected);
});

test('an answer that kept breaking off reads as the provider being unreachable, and a refusal after it as a refusal', () => {
    const failures = new CodexFailures(() => undefined, null);
    const broken = { codexErrorInfo: 'other', message: 'stream disconnected before completion' };
    failures.retrying(
        {
            codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } },
            message: 'Reconnecting... 5/5',
        },
        false
    );
    expect(meaningOf(failures.of(broken, null))).toEqual(unreachable);
    expect(meaningOf(failures.of({ ...broken, message: 'Bad tool schema' }, null))).toEqual(
        needsPerson
    );

    failures.recovered();
    expect(meaningOf(failures.of(broken, null))).toEqual(needsPerson);
});

test('Codex may look for a connection for three minutes, longer while it compacts, and one it finds starts the count again', () => {
    jest.useFakeTimers();
    cleanups.push(() => void jest.useRealTimers());
    const gaveUp: TurnEvent[] = [];
    const failures = new CodexFailures((event) => gaveUp.push(event), null);
    const lost = {
        additionalDetails: 'Connection failed: error sending request',
        codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } },
        message: 'Reconnecting... 2/5',
    };
    failures.retrying(lost, false);
    jest.advanceTimersByTime(outageBoundMs - 1);
    failures.recovered();
    failures.retrying(lost, false);
    jest.advanceTimersByTime(outageBoundMs - 1);
    failures.retrying(lost, false);
    expect(gaveUp).toEqual([]);
    jest.advanceTimersByTime(1);

    expect(gaveUp.map(meaningOf)).toEqual([unreachable]);
    expect(gaveUp[0]).toMatchObject({
        error: { message: 'The Codex turn failed: Connection failed: error sending request' },
    });

    failures.recovered();
    failures.retrying(lost, true);
    jest.advanceTimersByTime(outageBoundMs);
    expect(gaveUp).toHaveLength(1);
});

test('history its own account can no longer open counts as a refused session, so the Server starts a fresh one', async () => {
    const rig = await codexRig({
        answer: refusesHistory,
    });

    expect(await failureOf(rig)).toEqual({
        failureCode: 'session-resume-rejected',
        failureKind: 'session-resume',
    });
});

test('a compaction OpenAI refuses says the conversation could not be compacted', async () => {
    const rig = await codexRig({
        answer: ({ input }) =>
            input.at(-1)?.type === 'compaction_trigger'
                ? responds([])
                : calls('c_1', 'shell', { command: ['read'] }, 60_000),
        settings: { compactAtTokens: 50_000 },
        tools: {
            shell: () =>
                Promise.resolve({ content: [{ text: 'read', type: 'text' }], isError: false }),
        },
    });

    expect(await failureOf(rig)).toEqual({
        failureCode: 'compaction-failed',
        failureKind: 'input',
    });
});

test('a 403 with nothing in it comes from the network, not the sign-in, so the turn tries again', async () => {
    const rig = await codexRig({
        answer: inTurn(emptyRefusal, emptyRefusal, () => says('msg_1', 'Here.')),
    });
    const session = await rig.open();
    const turn = await session.startTurn({ prompt: 'Hello.', signal: live() });

    expect((await eventsOf(turn.events)).at(-1)?.type).toBe('turn-finish');
});

test('a 403 with nothing in it that never stops reads as OpenAI being unreachable, and one with a reason as a lost sign-in', () => {
    const failures = new CodexFailures(() => undefined, null);
    const refused = (reason: string) =>
        failures.of(
            {
                codexErrorInfo: { httpConnectionFailed: { httpStatusCode: 403 } },
                message: `unexpected status 403 Forbidden: ${reason}, url: https://chatgpt.com/`,
            },
            null
        );

    expect(meaningOf(refused('Unknown error'))).toEqual(unreachable);
    expect(refused('Your account has been deactivated.')).toMatchObject({ category: 'access' });
});

function emptyRefusal() {
    return new Response(null, { status: 403 });
}
