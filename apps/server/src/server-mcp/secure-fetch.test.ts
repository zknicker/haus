import { describe, expect, test } from 'bun:test';
import { secureMcpFetch } from './secure-fetch.ts';

const tokenRequest = {
    body: new URLSearchParams({ code: 'code-1', grant_type: 'authorization_code' }),
    method: 'POST',
} satisfies RequestInit;

describe('secureMcpFetch token responses', () => {
    test('a 200 OAuth error from a token endpoint becomes a 400 with the same body', async () => {
        const body = { error: 'bad_verification_code', error_description: 'The code is wrong.' };
        using server = respondWith(() => Response.json(body));

        const response = await secureMcpFetch(`${server.url}token`, tokenRequest);

        expect(response.status).toBe(400);
        expect(response.headers.get('content-type')).toBe('application/json;charset=utf-8');
        expect(await response.json()).toEqual(body);
    });

    test.each([
        ['a token success', Response.json({ access_token: 'gho_token', token_type: 'bearer' })],
        ['a form-encoded token', new Response('access_token=gho_token&token_type=bearer')],
    ])('%s passes through with status 200 and its body intact', async (_name, upstream) => {
        const text = await upstream.clone().text();
        using server = respondWith(() => upstream.clone());

        const response = await secureMcpFetch(`${server.url}token`, tokenRequest);

        expect(response.status).toBe(200);
        expect(await response.text()).toBe(text);
    });

    test('a JSON-RPC request whose body carries an error field keeps its 200', async () => {
        const body = {
            error: { code: -32_601, message: 'Method not found' },
            id: 1,
            jsonrpc: '2.0',
        };
        using server = respondWith(() => Response.json(body));

        const response = await secureMcpFetch(`${server.url}mcp`, {
            body: JSON.stringify({ id: 1, jsonrpc: '2.0', method: 'tools/list' }),
            method: 'POST',
        });

        expect(response.status).toBe(200);
        expect(await response.json()).toEqual(body);
    });
});

function respondWith(respond: () => Response) {
    return Bun.serve({ fetch: respond, hostname: '127.0.0.1', port: 0 });
}
