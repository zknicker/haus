import { appProtocolHeaders, appProtocolVersion } from '../packages/haus-api/src/app-protocol.ts';
import { resolveDevPorts } from './dev-ports.mjs';
export class InfraError extends Error {}

export function createTrpc(auth, serverUrl) {
    return trpc;
    async function trpc(path, input = {}) {
        const token = await auth.getToken();
        const response = await fetch(`${serverUrl}/trpc/${path}`, {
            body: JSON.stringify(input),
            headers: {
                ...protocolHeaders(),
                authorization: `Bearer ${token}`,
                'content-type': 'application/json',
            },
            method: 'POST',
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            throw new Error(`${path} failed (${response.status}): ${formatPayload(payload)}`);
        }
        return payload?.result?.data ?? null;
    }
}
export async function createDevAuthSession(serverUrl) {
    const origin = new URL(serverUrl);
    assert(
        ['localhost', '127.0.0.1', '::1'].includes(origin.hostname),
        'Development auth requires a loopback Haus Server URL'
    );

    const endpoint = new URL('/auth/dev/session', origin);
    let current = await requestSession(null);
    let refreshing;

    async function requestSession(sessionToken) {
        let response;
        try {
            response = await fetch(endpoint, {
                body: JSON.stringify({
                    client: 'desktop',
                    ...(sessionToken ? { sessionToken } : {}),
                }),
                headers: { 'content-type': 'application/json' },
                method: 'POST',
            });
        } catch (error) {
            throw new InfraError(`Local Haus auth request failed: ${String(error)}`, {
                cause: error,
            });
        }
        const payload = await response.json().catch(() => null);
        if (!(response.ok && payload?.session?.accessToken && payload?.sessionToken)) {
            throw new Error(
                `Local Haus sign-in failed (${response.status}): ${formatPayload(payload)}`
            );
        }
        return payload;
    }

    return {
        async close() {
            const session = current;
            current = null;
            if (!session) {
                return;
            }
            const response = await fetch(new URL('/auth/logout', origin), {
                body: JSON.stringify({ client: 'desktop', sessionToken: session.sessionToken }),
                headers: {
                    'content-type': 'application/json',
                    'x-haus-session-request': '1',
                },
                method: 'POST',
            });
            if (!response.ok) {
                throw new Error(`Local Haus sign-out failed (${response.status}).`);
            }
        },
        async getToken() {
            if (!current) {
                throw new Error('Local Haus auth session is closed.');
            }
            if (Date.parse(current.session.expiresAt) - Date.now() <= 15_000) {
                refreshing ??= requestSession(current.sessionToken)
                    .then((session) => {
                        current = session;
                    })
                    .finally(() => {
                        refreshing = undefined;
                    });
                await refreshing;
            }
            return current.session.accessToken;
        },
    };
}

function protocolHeaders() {
    return {
        [appProtocolHeaders.productVersion]: 'dev-eval',
        [appProtocolHeaders.protocolVersion]: String(appProtocolVersion),
    };
}

export function resolveServerUrl(repositoryRoot) {
    const explicit = resolveFlag('--server');
    if (explicit) {
        return explicit.replace(/\/$/u, '');
    }
    return `http://localhost:${resolveDevPorts({ repositoryRoot }).hausPort}`;
}

export function resolveFlag(name) {
    const index = process.argv.indexOf(name);
    return index === -1 ? null : (process.argv[index + 1] ?? null);
}

export function selectServer(servers, requestedServerId) {
    assert(Array.isArray(servers) && servers.length > 0, 'No Servers are available');
    if (requestedServerId) {
        const server = servers.find((candidate) => candidate.id === requestedServerId);
        assert(server, `No accessible Server has id ${requestedServerId}`);
        return server;
    }
    return servers.find((server) => server.slug === 'dev') ?? servers[0];
}

function formatPayload(payload) {
    return JSON.stringify(payload)?.slice(0, 400) ?? 'no response body';
}

export function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}
