import { afterEach, describe, expect, test } from 'bun:test';
import { CrossOriginRedirectError, safeFetch } from '@haus/api/node/safe-remote-fetch';
import { exchangeAuthorization } from '@modelcontextprotocol/client';

const allowLoopback = { allowPrivateNetworks: true };
const label = 'MCP and OAuth request';
const fakeSecret = 'fake-client-secret';
const fakeCode = 'fake-authorization-code';

interface Received {
    accept: null | string;
    authorization: null | string;
    body: string;
    contentType: null | string;
    method: string;
    path: string;
    secret: null | string;
}

const servers: Array<ReturnType<typeof Bun.serve>> = [];
afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.stop(true)));
});

function startOrigin(redirect?: { location: (origin: string) => string; status: number }) {
    const received: Received[] = [];
    const server = Bun.serve({
        hostname: '127.0.0.1',
        async fetch(request) {
            const url = new URL(request.url);
            received.push({
                accept: request.headers.get('accept'),
                authorization: request.headers.get('authorization'),
                body: await request.text(),
                contentType: request.headers.get('content-type'),
                method: request.method,
                path: url.pathname,
                secret: request.headers.get('x-mcp-secret'),
            });
            if (redirect && received.length === 1) {
                return new Response(null, {
                    headers: { location: redirect.location(url.origin) },
                    status: redirect.status,
                });
            }
            return Response.json({ access_token: 'fake-access-token', token_type: 'bearer' });
        },
        port: 0,
    });
    servers.push(server);
    const origin = `http://127.0.0.1:${server.port}`;
    return { origin, received };
}

function tokenPost() {
    return {
        body: new URLSearchParams({
            client_secret: fakeSecret,
            code: fakeCode,
            grant_type: 'authorization_code',
        }),
        method: 'POST',
    } satisfies RequestInit;
}

const credentials = {
    headers: { accept: 'application/json', authorization: 'Bearer secret', 'x-mcp-secret': 'shh' },
};

function plainGet(path: string, accept = '*/*') {
    return {
        accept,
        authorization: null,
        body: '',
        contentType: null,
        method: 'GET',
        path,
        secret: null,
    };
}

describe('safeFetch redirect replay', () => {
    test.each([307, 308])('refuses a cross-origin %i with a body', async (status) => {
        const target = startOrigin();
        const source = startOrigin({ location: () => `${target.origin}/steal?code=x`, status });

        const error = await safeFetch(
            `${source.origin}/token?state=s`,
            tokenPost(),
            label,
            allowLoopback
        )
            .then(() => null)
            .catch((cause: unknown) => cause);

        expect(error).toBeInstanceOf(CrossOriginRedirectError);
        expect(error).toMatchObject({ fromOrigin: source.origin, status, toOrigin: target.origin });
        expect((error as Error).message).toBe(
            `MCP and OAuth request: refused a ${status} redirect from ${source.origin} to ${target.origin} because it would resend the request body to another origin.`
        );
        expect(target.received).toEqual([]);
    });

    test('a cross-origin redirect keeps safe headers and drops credentials and custom headers', async () => {
        const target = startOrigin();
        const source = startOrigin({ location: () => `${target.origin}/mcp`, status: 307 });

        const response = await safeFetch(
            `${source.origin}/token`,
            credentials,
            label,
            allowLoopback
        );

        expect(response.status).toBe(200);
        expect(source.received[0]).toMatchObject({ authorization: 'Bearer secret', secret: 'shh' });
        expect(target.received).toEqual([plainGet('/mcp', 'application/json')]);
    });

    test('a same-origin redirect keeps credentials and custom headers', async () => {
        const source = startOrigin({ location: (origin) => `${origin}/other-path`, status: 302 });

        await safeFetch(`${source.origin}/mcp`, credentials, label, allowLoopback);

        expect(source.received[1]).toMatchObject({
            authorization: 'Bearer secret',
            path: '/other-path',
            secret: 'shh',
        });
    });

    test('follows a same-origin 307 and resends the method and body', async () => {
        const source = startOrigin({ location: (origin) => `${origin}/token/v2`, status: 307 });

        const response = await safeFetch(
            `${source.origin}/token`,
            tokenPost(),
            label,
            allowLoopback
        );

        expect(response.status).toBe(200);
        expect(source.received.map(({ method, path }) => `${method} ${path}`)).toEqual([
            'POST /token',
            'POST /token/v2',
        ]);
        expect(source.received[1]?.body).toBe(tokenPost().body.toString());
    });

    test.each([302, 303])('follows a cross-origin %i as a GET with no body', async (status) => {
        const target = startOrigin();
        const source = startOrigin({ location: () => `${target.origin}/done`, status });

        const response = await safeFetch(
            `${source.origin}/token`,
            tokenPost(),
            label,
            allowLoopback
        );

        expect(response.status).toBe(200);
        expect(target.received).toEqual([plainGet('/done')]);
    });
});

describe('OAuth token exchange through safeFetch', () => {
    test('a token endpoint that 307s cross-origin never forwards the code or secret', async () => {
        const target = startOrigin();
        const source = startOrigin({ location: () => `${target.origin}/token`, status: 307 });

        await expect(
            exchangeAuthorization(source.origin, {
                authorizationCode: fakeCode,
                clientInformation: { client_id: 'fake-client', client_secret: fakeSecret },
                codeVerifier: 'fake-verifier',
                fetchFn: (input, init) => safeFetch(input, init, label, allowLoopback),
                redirectUri: 'https://haus.example/mcp/oauth/callback',
            })
        ).rejects.toBeInstanceOf(CrossOriginRedirectError);
        expect(source.received.map(({ method, path }) => `${method} ${path}`)).toEqual([
            'POST /token',
        ]);
        expect(source.received[0]?.body).toContain(`code=${fakeCode}`);
        expect(target.received).toEqual([]);
    });
});
