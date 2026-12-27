import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { BLOCKED_MESSAGE, safeFetch } from '@haus/api/node/safe-remote-fetch';
import { createTestCertificates, opensslAvailable } from './safe-remote-fetch-test-certificates.ts';

const describeIfOpenssl = opensslAvailable ? describe : describe.skip;
const label = 'MCP and OAuth request';
const publicAddress = '203.0.113.10';
const privateAddress = '10.0.0.7';

describeIfOpenssl('safeFetch private network guard', () => {
    let certificates: Awaited<ReturnType<typeof createTestCertificates>>;
    let socketCount = 0;
    const servers: Array<ReturnType<typeof Bun.serve>> = [];

    beforeAll(async () => {
        certificates = await createTestCertificates();
    });

    afterEach(async () => {
        await Promise.all(servers.splice(0).map((server) => server.stop(true)));
    });

    afterAll(async () => {
        await certificates.remove();
    });

    function startOrigin(redirectTo?: string) {
        const received: string[] = [];
        socketCount += 1;
        const unix = join(certificates.directory, `origin-${socketCount}.sock`);
        const server = Bun.serve({
            fetch(request) {
                received.push(`${request.headers.get('host')} ${new URL(request.url).pathname}`);
                if (redirectTo && received.length === 1) {
                    return new Response(null, { headers: { location: redirectTo }, status: 302 });
                }
                return new Response('reached');
            },
            tls: certificates.leaf,
            unix,
        });
        servers.push(server);
        const init = { tls: { ca: certificates.ca }, unix } as RequestInit;
        return { init, received };
    }

    function publicOnly(answers: Record<string, string[]>) {
        return {
            allowPrivateNetworks: false,
            lookupHost: async (hostname: string) => answers[hostname] ?? [],
        };
    }

    test('reaches a host that resolves to a public address', async () => {
        const origin = startOrigin();

        const response = await safeFetch(
            'https://public.example.test/mcp',
            origin.init,
            label,
            publicOnly({ 'public.example.test': [publicAddress] })
        );

        expect(await response.text()).toBe('reached');
        expect(origin.received).toEqual(['public.example.test /mcp']);
    });

    test.each([
        ['a private address', [privateAddress]],
        ['a public and a private address', [publicAddress, privateAddress]],
    ])('refuses a host that resolves to %s before connecting', async (_name, addresses) => {
        const origin = startOrigin();

        await expect(
            safeFetch(
                'https://internal.example.test/mcp',
                origin.init,
                label,
                publicOnly({ 'internal.example.test': addresses })
            )
        ).rejects.toThrow(`${label}: ${BLOCKED_MESSAGE}`);
        expect(origin.received).toEqual([]);
    });

    test.each(['https://internal.example.test/secrets', 'https://127.0.0.1/secrets'])(
        'refuses a redirect from a public host to %s before the second hop',
        async (location) => {
            const origin = startOrigin(location);

            await expect(
                safeFetch(
                    'https://public.example.test/mcp',
                    origin.init,
                    label,
                    publicOnly({
                        'internal.example.test': [privateAddress],
                        'public.example.test': [publicAddress],
                    })
                )
            ).rejects.toThrow(`${label}: ${BLOCKED_MESSAGE}`);
            expect(origin.received).toEqual(['public.example.test /mcp']);
        }
    );
});
