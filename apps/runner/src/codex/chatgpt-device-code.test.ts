import { afterEach, describe, expect, test } from 'bun:test';
import { manualClock } from '../manual-clock.ts';
import { drainCleanups, live } from '../runner-test-server.ts';
import { type AuthAnswer, chatGptAuthStandIn, issues } from './chatgpt-auth-stand-in.ts';
import { signInWithDeviceCode } from './chatgpt-device-code.ts';

afterEach(drainCleanups);

const limitMs = 15 * 60_000;
const approves = () => Response.json({ authorization_code: 'code-1', code_verifier: 'verifier-1' });
const empty = (status: number) => () => new Response(null, { status });
const answersError = (error: unknown) => () => Response.json({ error }, { status: 400 });

function signingIn(input: { interval?: number | string; poll: readonly AuthAnswer[] }) {
    const auth = chatGptAuthStandIn({
        poll: input.poll,
        token: issues('first'),
        userCode: () =>
            Response.json({
                device_auth_id: 'device-1',
                interval: input.interval ?? 5,
                user_code: 'CODE-1',
            }),
    });
    const time = manualClock();
    const delays: number[] = [];
    let next = time.nextTimer();
    const signedIn = signInWithDeviceCode({
        authUrl: auth.url,
        clock: {
            schedule(callback, delayMs) {
                delays.push(delayMs);
                return time.clock.schedule(callback, delayMs);
            },
        },
        onCode: () => undefined,
        signal: live(),
    });
    return {
        auth,
        delays,
        async passWait(ms?: number) {
            await next;
            next = time.nextTimer();
            if (delays.length === 1) {
                await next;
                next = time.nextTimer();
            }
            time.advance(ms ?? delays.at(-1) ?? 0);
        },
        signedIn,
    };
}

describe('ChatGPT device-code polling', () => {
    test('403, 404 and a pending answer keep polling at the interval, and slow_down adds five seconds for good', async () => {
        const { auth, delays, passWait, signedIn } = signingIn({
            poll: [
                empty(403),
                empty(404),
                answersError({ code: 'deviceauth_authorization_pending' }),
                answersError('slow_down'),
                empty(403),
                approves,
            ],
        });
        for (const _ of [1, 2, 3, 4, 5]) {
            await passWait();
        }

        expect(await signedIn).toMatchObject({ accountId: 'acct_1', refresh: 'refresh-first' });
        expect(delays).toEqual([limitMs, 5000, 5000, 5000, 10_000, 10_000]);
        expect(auth.sent('poll')).toHaveLength(6);
    });

    test('an interval sent as text counts, and none is shorter than a second', async () => {
        const text = signingIn({ interval: ' 7 ', poll: [empty(403), approves] });
        await text.passWait();
        await text.signedIn;
        const zero = signingIn({ interval: 0, poll: [empty(403), approves] });
        await zero.passWait();
        await zero.signedIn;

        expect([text.delays, zero.delays]).toEqual([
            [limitMs, 7000],
            [limitMs, 1000],
        ]);
    });

    test('a code nobody approves in fifteen minutes ends the sign-in', async () => {
        const { auth, passWait, signedIn } = signingIn({ poll: [empty(403)] });
        const failure = signedIn.catch((error: unknown) => error);
        await passWait(limitMs);

        expect(await failure).toEqual(new Error('Device flow timed out'));
        expect(auth.sent('poll')).toHaveLength(1);
    });

    test('any other refusal ends the sign-in at once', async () => {
        const { signedIn } = signingIn({ poll: [answersError('expired_token')] });

        await expect(signedIn).rejects.toThrow(
            'OpenAI Codex device auth failed with status 400: expired_token'
        );
    });

    test.each([
        [404, 'OpenAI Codex device code login is not enabled for this server.'],
        [500, 'OpenAI Codex device code request failed with status 500'],
        [200, 'Invalid OpenAI Codex device code response'],
    ])('a code request answered %i says so', async (status, detail) => {
        const auth = chatGptAuthStandIn({ userCode: empty(status) });

        await expect(
            signInWithDeviceCode({
                authUrl: auth.url,
                clock: manualClock().clock,
                onCode: () => undefined,
                signal: live(),
            })
        ).rejects.toThrow(detail);
    });
});
