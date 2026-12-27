import { afterEach, describe, expect, test } from 'bun:test';
import { safeFetch } from '@haus/api/node/safe-remote-fetch';
import { reachableAddress, refusingAddress } from './safe-remote-fetch-test-addresses.ts';

const label = 'MCP and OAuth request';
const connectionRefused = { code: expect.stringMatching(/^(?:ECONNREFUSED|ConnectionRefused)$/) };
const servers: Array<ReturnType<typeof Bun.serve>> = [];

afterEach(async () => {
    await Promise.all(servers.splice(0).map((server) => server.stop(true)));
});

describe('safeFetch address fallback', () => {
    test('tries IPv4 addresses before IPv6 ones, whatever order DNS returned', async () => {
        const v4 = listen('127.0.0.1', 0, 'v4');

        const response = await safeFetch(
            `http://mcp.example:${v4.port}/mcp`,
            { body: new Blob(['{}']).stream(), method: 'POST' },
            label,
            resolvingTo('::1', '127.0.0.1')
        );

        expect(await response.text()).toBe('v4');
    });

    test('replays a string body on the next address when the first refuses the connection', async () => {
        const reachable = listen(reachableAddress, 0, 'reachable');

        const response = await safeFetch(
            `http://mcp.example:${reachable.port}/mcp`,
            { body: '{}', method: 'POST' },
            label,
            resolvingTo(refusingAddress, reachableAddress)
        );

        expect(await response.text()).toBe('reachable');
        expect(reachable.received).toEqual([
            { body: '{}', host: `mcp.example:${reachable.port}`, method: 'POST' },
        ]);
    });

    test('throws the connect error once every address has refused', async () => {
        await expect(
            safeFetch(
                `http://mcp.example:${freePort()}/mcp`,
                undefined,
                label,
                resolvingTo(refusingAddress, reachableAddress)
            )
        ).rejects.toMatchObject(connectionRefused);
    });

    test('returns an HTTP error response without trying the next address', async () => {
        const down = listen('127.0.0.1', 0, 'down', 503);

        const response = await safeFetch(
            `http://mcp.example:${down.port}/mcp`,
            undefined,
            label,
            resolvingTo('127.0.0.1', '127.0.0.1')
        );

        expect(response.status).toBe(503);
        expect(down.received).toHaveLength(1);
    });

    test('does not replay a stream body on another address', async () => {
        const reachable = listen(reachableAddress, 0, 'reachable');

        await expect(
            safeFetch(
                `http://mcp.example:${reachable.port}/mcp`,
                { body: new Blob(['{}']).stream(), method: 'POST' },
                label,
                resolvingTo(refusingAddress, reachableAddress)
            )
        ).rejects.toMatchObject(connectionRefused);
        expect(reachable.received).toEqual([]);
    });
});

function resolvingTo(...addresses: string[]) {
    return { allowPrivateNetworks: true, lookupHost: async () => addresses };
}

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

function freePort() {
    const server = Bun.serve({ fetch: () => new Response(), hostname: reachableAddress, port: 0 });
    const port = server.port as number;
    server.stop(true);
    return port;
}
