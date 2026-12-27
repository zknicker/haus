import dns from 'node:dns';
import net from 'node:net';
import * as z from 'zod';
import { isBlockedNetworkAddress } from './network-guard.ts';

export const BLOCKED_MESSAGE =
    "This address isn't allowed: it points to a private or local network.";
export const SCHEME_MESSAGE = 'Remote MCP and OAuth URLs must use HTTPS.';

export interface SafeFetchOptions {
    allowPrivateNetworks: boolean;
    siteDomain?: string;
    lookupHost?: (hostname: string) => Promise<string[]>;
}

interface PinnedTls {
    serverName: string;
}

type PinnedRequestInit = RequestInit & { tls?: PinnedTls };

interface PinnedRequestTarget {
    hostHeader: string;
    tls?: PinnedTls;
    urls: URL[];
}

const codedFailureSchema = z.object({ code: z.string() });

const redirectStatuses = new Set([301, 302, 303, 307, 308]);
const replayStatuses = new Set([307, 308]);
const maxHops = 5;

// WARNING: ETIMEDOUT can fire after sending; replaying a POST could run an MCP tool call twice.
const CONNECT_FAILURE_CODES = new Set([
    'EADDRNOTAVAIL',
    'ECONNREFUSED',
    'EHOSTUNREACH',
    'ENETUNREACH',
    'ConnectionRefused',
    'FailedToOpenSocket',
]);

// WARNING: Cross-origin hops drop every other header: any of them may carry a secret.
const SAFE_CROSS_ORIGIN_HEADERS = new Set([
    'accept',
    'accept-encoding',
    'accept-language',
    'content-length',
    'content-type',
    'user-agent',
]);

// WARNING: Name origins only in this message: redirect paths and queries can carry secrets.
export class CrossOriginRedirectError extends Error {
    readonly fromOrigin: string;
    readonly status: number;
    readonly toOrigin: string;

    constructor(label: string, status: number, from: URL, to: URL) {
        super(
            `${label}: refused a ${status} redirect from ${from.origin} to ${to.origin} because it would resend the request body to another origin.`
        );
        this.name = 'CrossOriginRedirectError';
        this.fromOrigin = from.origin;
        this.status = status;
        this.toOrigin = to.origin;
    }
}

async function resolveConnectAddresses(
    hostname: string,
    lookupHost: (hostname: string) => Promise<string[]>
) {
    if (net.isIP(hostname)) {
        return [hostname];
    }
    try {
        return await lookupHost(hostname);
    } catch {
        return [];
    }
}

async function lookupDns(hostname: string) {
    const records = await dns.promises.lookup(hostname, { all: true });
    return records.map((record) => record.address);
}

async function assertAllowedFetchTarget(url: URL, label: string, options: SafeFetchOptions) {
    const domain = options.siteDomain;
    if (
        domain &&
        (url.protocol !== 'https:' ||
            url.port ||
            (url.hostname !== domain && !url.hostname.endsWith('.' + domain)))
    ) {
        throw new Error('Icon request left the assigned site.');
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        throw new Error(`${label}: ${SCHEME_MESSAGE}`);
    }
    if (url.protocol === 'http:' && !options.allowPrivateNetworks) {
        throw new Error(`${label}: ${SCHEME_MESSAGE}`);
    }
    if (url.username || url.password) {
        throw new Error(`${label}: ${BLOCKED_MESSAGE}`);
    }
    const addresses = await resolveConnectAddresses(
        stripBrackets(url.hostname),
        options.lookupHost ?? lookupDns
    );
    if (
        addresses.length === 0 ||
        (!options.allowPrivateNetworks && addresses.some(isBlockedNetworkAddress))
    ) {
        throw new Error(`${label}: ${BLOCKED_MESSAGE}`);
    }
    return addresses;
}

async function buildPinnedRequestTarget(url: URL, label: string, options: SafeFetchOptions) {
    const addresses = await assertAllowedFetchTarget(url, label, options);
    const ordered = [
        ...addresses.filter((address) => net.isIP(address) !== 6),
        ...addresses.filter((address) => net.isIP(address) === 6),
    ];
    const target: PinnedRequestTarget = {
        hostHeader: url.host,
        urls: ordered.map((address) => pinnedUrl(url, address)),
    };
    if (url.protocol === 'https:') {
        target.tls = { serverName: stripBrackets(url.hostname) };
    }
    return target;
}

export async function safeFetch(
    input: Parameters<typeof fetch>[0],
    init: Parameters<typeof fetch>[1] | undefined,
    label: string,
    options: SafeFetchOptions
) {
    let { requestInit, url }: { requestInit: PinnedRequestInit; url: URL } = normalizeInput(
        input,
        init
    );
    for (let hop = 0; hop < maxHops; hop += 1) {
        // WARNING: Every hop re-resolves and re-checks its address: a redirect can point inward.
        const target = await buildPinnedRequestTarget(url, label, options);
        const headers = new Headers(requestInit.headers);
        headers.set('Host', target.hostHeader);
        const callerTls = requestInit.tls;
        const pinnedInit: PinnedRequestInit = { ...requestInit, headers, redirect: 'manual' };
        const tls = target.tls ?? callerTls;
        if (tls) {
            // WARNING: `target.tls` spreads last: its serverName is what makes the address pin safe.
            pinnedInit.tls = { ...callerTls, ...tls };
        }
        const response = await fetchFirstReachable(target.urls, pinnedInit);
        if (!redirectStatuses.has(response.status)) {
            return response;
        }
        const location = response.headers.get('location');
        if (!location) {
            return response;
        }
        await response.body?.cancel();
        const redirectUrl = new URL(location, url);
        const crossOrigin = !isSameOrigin(url, redirectUrl);
        if (crossOrigin && replayStatuses.has(response.status) && requestInit.body != null) {
            throw new CrossOriginRedirectError(label, response.status, url, redirectUrl);
        }
        requestInit = nextRequestInit(requestInit, response.status, crossOrigin);
        url = redirectUrl;
    }
    throw new Error('Too many redirects');
}

async function fetchFirstReachable(urls: URL[], init: RequestInit) {
    const canRetry = !(init.body instanceof ReadableStream);
    for (const [index, url] of urls.entries()) {
        try {
            return await globalThis.fetch(url, init);
        } catch (error) {
            if (!canRetry || index === urls.length - 1 || !isConnectFailure(error)) {
                throw error;
            }
        }
    }
    throw new Error('No addresses to connect to');
}

function isConnectFailure(cause: unknown) {
    const parsed = codedFailureSchema.safeParse(cause);
    return parsed.success && CONNECT_FAILURE_CODES.has(parsed.data.code);
}

function pinnedUrl(url: URL, address: string) {
    const pinned = new URL(url.toString());
    // WARNING: The WHATWG URL hostname setter silently drops an unbracketed IPv6 literal.
    pinned.hostname = net.isIP(address) === 6 ? `[${address}]` : address;
    return pinned;
}

function normalizeInput(
    input: Parameters<typeof fetch>[0],
    init: Parameters<typeof fetch>[1] | undefined
) {
    if (input instanceof Request) {
        return {
            requestInit: {
                body: input.body,
                headers: input.headers,
                method: input.method,
                ...init,
            },
            url: new URL(input.url),
        };
    }
    return { requestInit: { ...init }, url: new URL(input.toString()) };
}

function nextRequestInit(requestInit: RequestInit, status: number, crossOrigin: boolean) {
    const method = (requestInit.method ?? 'GET').toUpperCase();
    const isGetOrHead = method === 'GET' || method === 'HEAD';
    const demoteToGet = status === 303 || (!isGetOrHead && (status === 301 || status === 302));
    let next = requestInit;
    if (demoteToGet) {
        const headers = new Headers(requestInit.headers);
        headers.delete('content-length');
        headers.delete('content-type');
        next = { ...requestInit, body: undefined, headers, method: 'GET' };
    }
    if (!crossOrigin) {
        return next;
    }
    return { ...next, headers: stripCrossOriginHeaders(new Headers(next.headers)) };
}

function isSameOrigin(a: URL, b: URL) {
    return a.protocol === b.protocol && a.hostname === b.hostname && a.port === b.port;
}

function stripCrossOriginHeaders(headers: Headers) {
    const safe = new Headers();
    for (const [name, value] of headers) {
        if (SAFE_CROSS_ORIGIN_HEADERS.has(name.toLowerCase())) {
            safe.set(name, value);
        }
    }
    return safe;
}

function stripBrackets(hostname: string) {
    return hostname.replace(/^\[|\]$/g, '');
}
