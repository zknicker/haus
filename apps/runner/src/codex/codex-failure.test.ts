import { afterEach, expect, jest, test } from 'bun:test';
import { cleanups, drainCleanups, live } from '../runner-test-server.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { classifyFailure, type FailureFields } from '../turn/turn-failure.ts';
import { CodexFailures, outageBoundMs } from './codex-failure.ts';
import type { CodexError } from './codex-messages.ts';
import { calls, codexRig, eventsOf, failsWith, responds } from './codex-stand-in.ts';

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
const unreachable: FailureFields = {
    failureCode: 'provider-unavailable',
    failureKind: 'transport',
};

test.each([
    'usage_not_included',
    'insufficient_quota',
    'credit_balance_exhausted',
    'api_key_spend_limit_exceeded',
    'project_spend_limit_exceeded',
    'organization_spend_limit_exceeded',
    'server_is_overloaded',
    'policy_capacity_unavailable',
])('%s from OpenAI makes the Agent wait, not pause', async (code) => {
    expect(await failureOf(await codexRig({ answer: failsWith(code) }))).toEqual(waits);
});

const reported: [string, CodexError['codexErrorInfo'], FailureFields][] = [
    ['rateLimitExceeded', 'rateLimitExceeded', waits],
    ['flexUnavailable', 'flexUnavailable', waits],
    ['gatewaySpendLimitExceeded', 'gatewaySpendLimitExceeded', waits],
    ['a 429', { responseTooManyFailedAttempts: { httpStatusCode: 429 } }, waits],
    ['high demand', 'internalServerError', unreachable],
    ['a 503', { httpConnectionFailed: { httpStatusCode: 503 } }, unreachable],
    ['no connection', { httpConnectionFailed: { httpStatusCode: null } }, unreachable],
    [
        'an unknown model',
        'modelNotFound',
        { failureCode: 'model-unavailable', failureKind: 'configuration' },
    ],
    ['a bad request', 'badRequest', { failureCode: 'provider-error', failureKind: 'unknown' }],
];

test.each(reported)('%s keeps its own meaning', (_name, codexErrorInfo, expected) => {
    const event = new CodexFailures(() => undefined).of(
        { codexErrorInfo, message: 'It broke.' },
        null
    );

    expect(meaningOf(event)).toEqual(expected);
});

test('an answer that kept breaking off reads as the provider being unreachable', () => {
    const failures = new CodexFailures(() => undefined);
    const broken = { codexErrorInfo: 'other', message: 'stream disconnected before completion' };
    failures.retrying({
        codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } },
        message: 'Reconnecting... 5/5',
    });
    expect(meaningOf(failures.of(broken, null))).toEqual(unreachable);

    failures.recovered();
    expect(meaningOf(failures.of(broken, null))).toEqual({
        failureCode: 'provider-error',
        failureKind: 'unknown',
    });
});

test('Codex may look for a connection for three minutes, and one it finds starts the count again', () => {
    jest.useFakeTimers();
    cleanups.push(() => void jest.useRealTimers());
    const gaveUp: TurnEvent[] = [];
    const failures = new CodexFailures((event) => gaveUp.push(event));
    const lost = {
        additionalDetails: 'Connection failed: error sending request',
        codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } },
        message: 'Reconnecting... 2/5',
    };
    failures.retrying(lost);
    jest.advanceTimersByTime(outageBoundMs - 1);
    failures.recovered();
    failures.retrying(lost);
    jest.advanceTimersByTime(outageBoundMs - 1);
    failures.retrying(lost);
    expect(gaveUp).toEqual([]);
    jest.advanceTimersByTime(1);

    expect(gaveUp.map(meaningOf)).toEqual([unreachable]);
    expect(gaveUp[0]).toMatchObject({
        error: { message: 'The Codex turn failed: Connection failed: error sending request' },
    });
});

test('history another ChatGPT account sealed counts as a refused session, so the Server starts a fresh one', async () => {
    const rig = await codexRig({
        answer: () =>
            Response.json(
                {
                    error: {
                        code: 'invalid_encrypted_content',
                        message: 'The encrypted content for item rs_1 could not be verified.',
                        type: 'invalid_request_error',
                    },
                },
                { status: 400 }
            ),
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
