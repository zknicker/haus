import { describe, expect, test } from 'bun:test';
import { BLOCKED_MESSAGE, SCHEME_MESSAGE, safeFetch } from '@haus/api/node/safe-remote-fetch';

const label = 'MCP and OAuth request';
const publicOnly = { allowPrivateNetworks: false };

describe('safeFetch', () => {
    test.each([
        'https://localhost/mcp',
        'https://[::ffff:127.0.0.1]/',
        'https://2130706433/',
        'https://user:pass@1.1.1.1/',
    ])('refuses %s, which reaches a private address or carries credentials', async (url) => {
        await expect(safeFetch(url, undefined, label, publicOnly)).rejects.toThrow(
            `${label}: ${BLOCKED_MESSAGE}`
        );
    });

    test.each(['http://1.1.1.1/', 'ftp://1.1.1.1/'])('refuses the scheme of %s', async (url) => {
        await expect(safeFetch(url, undefined, label, publicOnly)).rejects.toThrow(
            `${label}: ${SCHEME_MESSAGE}`
        );
    });

    test('reaches a loopback hostname over HTTP once private networks are allowed', async () => {
        using server = Bun.serve({
            fetch: () => new Response('ok'),
            hostname: '127.0.0.1',
            port: 0,
        });

        const response = await safeFetch(`http://localhost:${server.port}/mcp`, undefined, label, {
            allowPrivateNetworks: true,
        });

        expect(await response.text()).toBe('ok');
    });
});
