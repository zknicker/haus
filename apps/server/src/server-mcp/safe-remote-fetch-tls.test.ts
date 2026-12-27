import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { safeFetch } from '@haus/api/node/safe-remote-fetch';
import { reachableAddress, refusingAddress } from './safe-remote-fetch-test-addresses.ts';
import { createTestCertificates, opensslAvailable } from './safe-remote-fetch-test-certificates.ts';

const describeIfOpenssl = opensslAvailable ? describe : describe.skip;
const label = 'tls pinning proof';

describeIfOpenssl('safeFetch TLS pinning', () => {
    let certificates: Awaited<ReturnType<typeof createTestCertificates>>;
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

    function listen(hostname: string, port: number, text: string, tls = certificates.leaf) {
        const hosts: string[] = [];
        const server = Bun.serve({
            fetch(request) {
                hosts.push(request.headers.get('host') ?? '');
                return new Response(text);
            },
            hostname,
            port,
            tls,
        });
        servers.push(server);
        return { hosts, port: server.port as number };
    }

    function pinnedTo(...addresses: string[]) {
        return { allowPrivateNetworks: true, lookupHost: async () => addresses };
    }

    test('connects to the resolved IP while validating the certificate against the original hostname', async () => {
        const v4 = listen('127.0.0.1', 0, 'pinned-ok');

        const response = await safeFetch(
            `https://pinned.example.test:${v4.port}/`,
            { tls: { ca: certificates.ca } } as RequestInit,
            label,
            pinnedTo('127.0.0.1')
        );

        expect(await response.text()).toBe('pinned-ok');
        expect(v4.hosts).toEqual([`pinned.example.test:${v4.port}`]);
    });

    test('falls back to the next validated address when the first refuses the connection', async () => {
        const reachable = listen(reachableAddress, 0, 'fallback-ok');

        const response = await safeFetch(
            `https://pinned.example.test:${reachable.port}/`,
            { body: '{}', method: 'POST', tls: { ca: certificates.ca } } as RequestInit,
            label,
            pinnedTo(refusingAddress, reachableAddress)
        );

        expect(await response.text()).toBe('fallback-ok');
        expect(reachable.hosts).toEqual([`pinned.example.test:${reachable.port}`]);
    });

    test('surfaces a certificate failure without trying the next address', async () => {
        const mismatched = listen('127.0.0.1', 0, 'wrong-name', certificates.mismatchedName);

        await expect(
            safeFetch(
                `https://pinned.example.test:${mismatched.port}/`,
                { tls: { ca: certificates.ca } } as RequestInit,
                label,
                pinnedTo('127.0.0.1', '::1')
            )
        ).rejects.toMatchObject({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
    });
});
