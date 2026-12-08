import { afterEach, describe, expect, test } from 'bun:test';
import dns from 'node:dns';
import net from 'node:net';
import { BLOCKED_MESSAGE, safeFetch } from './safe-remote-fetch.ts';

const label = 'MCP and OAuth request';
const allowLoopback = { allowPrivateNetworks: true };
const originalLookup = dns.promises.lookup;
const servers: Array<ReturnType<typeof Bun.serve>> = [];

afterEach(async () => {
    dns.promises.lookup = originalLookup;
    await Promise.all(servers.splice(0).map((server) => server.stop(true)));
});

describe('safeFetch address fallback', () => {
    test('tries IPv4 addresses before IPv6 ones, whatever order DNS returned', async () => {
        const v4 = listen('127.0.0.1', 0, 'v4');
        listen('::1', v4.port, 'v6');
        answerLookup('::1', '127.0.0.1');

        const response = await safeFetch(
            `http://mcp.example:${v4.port}/mcp`,
            undefined,
            label,
            allowLoopback
        );

        expect(await response.text()).toBe('v4');
    });

    test('replays a string body on the next address when the first refuses the connection', async () => {
        const v6 = listen('::1', freeIpv4Port(), 'v6');
        answerLookup('127.0.0.1', '::1');

        const response = await safeFetch(
            `http://mcp.example:${v6.port}/mcp`,
            { body: '{}', method: 'POST' },
            label,
            allowLoopback
        );

        expect(await response.text()).toBe('v6');
        expect(v6.received).toEqual([
            { body: '{}', host: `mcp.example:${v6.port}`, method: 'POST' },
        ]);
    });

    test('throws the connect error once every address has refused', async () => {
        answerLookup('127.0.0.1', '::1');

        await expect(
            safeFetch(`http://mcp.example:${freeIpv4Port()}/mcp`, undefined, label, allowLoopback)
        ).rejects.toMatchObject({ code: 'ConnectionRefused' });
    });

    test('returns an HTTP error response without trying the next address', async () => {
        const v4 = listen('127.0.0.1', 0, 'down', 503);
        const v6 = listen('::1', v4.port, 'v6');
        answerLookup('127.0.0.1', '::1');

        const response = await safeFetch(
            `http://mcp.example:${v4.port}/mcp`,
            undefined,
            label,
            allowLoopback
        );

        expect(response.status).toBe(503);
        expect(v6.received).toEqual([]);
    });

    test('does not replay a stream body on another address', async () => {
        const v6 = listen('::1', freeIpv4Port(), 'v6');
        answerLookup('127.0.0.1', '::1');

        await expect(
            safeFetch(
                `http://mcp.example:${v6.port}/mcp`,
                { body: new Blob(['{}']).stream(), method: 'POST' },
                label,
                allowLoopback
            )
        ).rejects.toMatchObject({ code: 'ConnectionRefused' });
        expect(v6.received).toEqual([]);
    });

    test('refuses the whole lookup when any answer is private, even after a public one', async () => {
        answerLookup('104.18.24.159', '::1');

        await expect(
            safeFetch('https://mcp.example/mcp', undefined, label, { allowPrivateNetworks: false })
        ).rejects.toThrow(`${label}: ${BLOCKED_MESSAGE}`);
    });
});

function listen(hostname: string, port: number, text: string, status = 200) {
    const received: Array<{ body: string; host: null | string; method: string }> = [];
    const server = Bun.serve({
        async fetch(request) {
            received.push({
                body: await request.text(),
                host: request.headers.get('host'),
                method: request.method,
            });
            return new Response(text, { status });
        },
        hostname,
        port,
    });
    servers.push(server);
    return { port: server.port as number, received };
}

function freeIpv4Port() {
    const server = Bun.serve({ fetch: () => new Response(), hostname: '127.0.0.1', port: 0 });
    const port = server.port as number;
    server.stop(true);
    return port;
}

function answerLookup(...addresses: string[]) {
    dns.promises.lookup = (() =>
        Promise.resolve(
            addresses.map((address) => ({ address, family: net.isIP(address) }))
        )) as unknown as typeof dns.promises.lookup;
}
