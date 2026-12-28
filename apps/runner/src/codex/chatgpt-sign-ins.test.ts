import { afterEach, describe, expect, test } from 'bun:test';
import { manualClock } from '../manual-clock.ts';
import { attachRunner, drainCleanups, serverStandIn } from '../runner-test-server.ts';
import { chatGptAuthStandIn, issues } from './chatgpt-auth-stand-in.ts';
import { chatGptToken } from './codex-connections.fixture.ts';

afterEach(drainCleanups);

const verificationUri = 'https://auth.openai.com/codex/device';
const clientId = 'app_EMoamEEZ73f0CkXaXp7hrann';

const hands = (name: string, interval: number | string) => () =>
    Response.json({ device_auth_id: `device-${name}`, interval, user_code: `CODE-${name}` });
const approves = (name: string) => () =>
    Response.json({ authorization_code: `code-${name}`, code_verifier: `verifier-${name}` });

async function signInRunner(answers: Parameters<typeof chatGptAuthStandIn>[0]) {
    const auth = chatGptAuthStandIn(answers);
    const server = serverStandIn();
    await attachRunner(server, {
        connections: { chatGptSignIn: { authUrl: auth.url, clock: manualClock().clock } },
    });
    await server.frame('runner-inventory');
    return {
        auth,
        cancel: (signInId: string) => server.send({ signInId, type: 'runner-sign-in-cancel' }),
        server,
        start: (signInId: string) =>
            server.send({
                provider: 'chatgpt',
                serverId: 'srv_1',
                signInId,
                type: 'runner-sign-in-start',
            }),
    };
}

describe('ChatGPT device-code sign-in', () => {
    test('two sign-ins run at once: each sends its code, then its credential when approved', async () => {
        const approvals = { a: Promise.withResolvers<void>(), b: Promise.withResolvers<void>() };
        const { auth, server, start } = await signInRunner({
            poll: async ({ device_auth_id: device }) => {
                const name = device === 'device-a' ? 'a' : 'b';
                await approvals[name].promise;
                return approves(name)();
            },
            token: ({ code }) => issues(code === 'code-a' ? 'first' : 'second')(),
            userCode: [hands('a', 5), hands('b', ' 5 ')],
        });

        start('sgn_1');
        expect(await server.frame('runner-sign-in-code')).toEqual({
            signInId: 'sgn_1',
            type: 'runner-sign-in-code',
            userCode: 'CODE-a',
            verificationUri,
        });
        start('sgn_2');
        expect(await server.frame('runner-sign-in-code')).toMatchObject({
            signInId: 'sgn_2',
            userCode: 'CODE-b',
        });

        approvals.b.resolve();
        expect(await server.frame('runner-sign-in-finished')).toEqual({
            result: {
                credential: {
                    access: chatGptToken('second'),
                    accountId: 'acct_1',
                    expires: expect.any(Number),
                    refresh: 'refresh-second',
                },
                status: 'connected',
            },
            signInId: 'sgn_2',
            type: 'runner-sign-in-finished',
        });
        approvals.a.resolve();
        expect(await server.frame('runner-sign-in-finished')).toMatchObject({
            result: { credential: { refresh: 'refresh-first' }, status: 'connected' },
            signInId: 'sgn_1',
        });
        expect(auth.sent('userCode')[0]).toEqual({ client_id: clientId });
        expect(auth.sent('poll')[0]).toEqual({ device_auth_id: 'device-a', user_code: 'CODE-a' });
        expect(auth.sent('token')[0]).toEqual({
            client_id: clientId,
            code: 'code-b',
            code_verifier: 'verifier-b',
            grant_type: 'authorization_code',
            redirect_uri: 'https://auth.openai.com/deviceauth/callback',
        });
    });

    test('a cancel ends a waiting sign-in as cancelled, and the same sign-in started twice runs once', async () => {
        const { auth, cancel, server, start } = await signInRunner({
            poll: () => new Response(null, { status: 403 }),
            userCode: hands('a', 5),
        });

        start('sgn_1');
        start('sgn_1');
        await server.frame('runner-sign-in-code');
        cancel('sgn_1');

        expect(await server.frame('runner-sign-in-finished')).toEqual({
            result: { detail: 'Sign-in cancelled.', status: 'cancelled' },
            signInId: 'sgn_1',
            type: 'runner-sign-in-finished',
        });
        expect(auth.sent('userCode')).toHaveLength(1);
        expect(auth.sent('token')).toEqual([]);
    });

    test('a provider refusal ends the sign-in as failed, and no answer’s text reaches the App', async () => {
        const secret = chatGptToken('leaked');
        const { server, start } = await signInRunner({
            poll: approves('a'),
            token: [
                () =>
                    Response.json(
                        { error: { code: 'access_denied', message: secret } },
                        { status: 400 }
                    ),
                () => Response.json({ error: secret }, { status: 400 }),
                () => new Response(secret, { status: 502 }),
                () => Response.json({ access_token: secret, expires_in: 3600 }),
                () =>
                    Response.json({
                        access_token: `header.${secret}`,
                        expires_in: 3600,
                        refresh_token: secret,
                    }),
            ],
            userCode: hands('a', 5),
        });
        const details: unknown[] = [];
        for (const signInId of ['sgn_1', 'sgn_2', 'sgn_3', 'sgn_4', 'sgn_5']) {
            start(signInId);
            details.push(await server.frame('runner-sign-in-finished'));
        }

        expect(details).toMatchObject(
            [
                'OpenAI Codex token exchange failed (400): access_denied',
                'OpenAI Codex token exchange failed (400)',
                'OpenAI Codex token exchange failed (502)',
                'OpenAI Codex token exchange response missing fields',
                'Failed to extract accountId from token',
            ].map((detail) => ({ result: { detail, status: 'failed' } }))
        );
        expect(JSON.stringify(details)).not.toContain(secret);
    });
});
