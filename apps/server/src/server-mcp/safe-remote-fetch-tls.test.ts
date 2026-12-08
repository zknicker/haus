import { afterAll, afterEach, beforeAll, describe, expect, test } from 'bun:test';
import { safeFetch } from './safe-remote-fetch.ts';
import { createTestCertificates, opensslAvailable } from './safe-remote-fetch-test-certificates.ts';

const describeIfOpenssl = opensslAvailable ? describe : describe.skip;
const label = 'tls pinning proof';

describeIfOpenssl('safeFetch TLS pinning', () => {
    let certificates: Awaited<ReturnType<typeof createTestCertificates>>;
    const servers: Array<ReturnType<typeof Bun.serve>> = [];

    beforeAll(async () => {
        certificates = await createTestCertificates();
    });

    afterAll(async () => {
        await certificates.remove();
    });

    afterEach(async () => {
        await Promise.all(servers.splice(0).map((server) => server.stop(true)));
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
        const v6 = listen('::1', 0, 'fallback-ok');

        const response = await safeFetch(
            `https://pinned.example.test:${v6.port}/`,
            { body: '{}', method: 'POST', tls: { ca: certificates.ca } } as RequestInit,
            label,
            pinnedTo('127.0.0.1', '::1')
        );

        expect(await response.text()).toBe('fallback-ok');
    });

    test('surfaces a certificate failure without trying the next address', async () => {
        const v4 = listen('127.0.0.1', 0, 'wrong-name', certificates.mismatchedName);
        const v6 = listen('::1', v4.port, 'v6');

        await expect(
            safeFetch(
                `https://pinned.example.test:${v4.port}/`,
                { tls: { ca: certificates.ca } } as RequestInit,
                label,
                pinnedTo('127.0.0.1', '::1')
            )
        ).rejects.toMatchObject({ code: 'ERR_TLS_CERT_ALTNAME_INVALID' });
        expect(v6.hosts).toEqual([]);
    });
});
