import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import type { McpPreset } from '@haus/api';
import { emptySecret, type McpSecret } from './connection-secret.ts';
import { startMcpAuthorization } from './oauth-sign-in.ts';
import { createMcpOAuthProvider } from './oauth.ts';
import type { McpRuntime } from './runtime.ts';

const redirectUrl = 'https://haus.chat/mcp/oauth/callback';
const githubMcpUrl = 'https://api.githubcopilot.com/mcp/';
const options = { allowAuthorizationServerOrigin: false, onRedirect() {} };
const clientEnvironment = {
    HAUS_GITHUB_APP_CLIENT_ID: 'github-client',
    HAUS_GITHUB_APP_CLIENT_SECRET: 'github-secret',
    HAUS_GOOGLE_OAUTH_CLIENT_ID: 'google-client',
    HAUS_GOOGLE_OAUTH_CLIENT_SECRET: 'google-secret',
};
const savedEnvironment = Object.keys(clientEnvironment).map((name) => [name, process.env[name]]);
const servers: Array<ReturnType<typeof Bun.serve>> = [];

beforeEach(() => {
    Object.assign(process.env, clientEnvironment);
});

afterEach(async () => {
    for (const [name, value] of savedEnvironment) {
        if (value === undefined) {
            delete process.env[name as string];
        } else {
            process.env[name as string] = value;
        }
    }
    await Promise.all(servers.splice(0).map((server) => server.stop(true)));
});

describe('configured OAuth clients', () => {
    test('a preset without a Server client registers dynamically with no scope', async () => {
        const provider = await createMcpOAuthProvider(
            fakeRuntime('merchbase', 'https://app.merchbase.co/mcp'),
            'mcp_merchbase',
            redirectUrl,
            options
        );

        expect(await provider.clientInformation()).toBeUndefined();
        expect(provider.clientMetadata).toMatchObject({
            redirect_uris: [redirectUrl],
            token_endpoint_auth_method: 'none',
        });
        expect(provider.clientMetadata.scope).toBeUndefined();
    });

    test.each([
        ['github', 'github-client', 'github-secret', 'client_secret_post'],
        ['google-calendar', 'google-client', 'google-secret', 'client_secret_basic'],
    ] as const)(
        '%s presents the Server client from the environment',
        async (preset, id, secret, method) => {
            const provider = await createMcpOAuthProvider(
                fakeRuntime(preset, githubMcpUrl),
                'mcp_preset',
                redirectUrl,
                options
            );

            expect(await provider.clientInformation()).toEqual({
                client_id: id,
                client_secret: secret,
            });
            expect(provider.clientMetadata.token_endpoint_auth_method).toBe(method);
        }
    );

    test('a missing GitHub client reports the connection unavailable', async () => {
        process.env.HAUS_GITHUB_APP_CLIENT_SECRET = '';
        const provider = await createMcpOAuthProvider(
            fakeRuntime('github', githubMcpUrl),
            'mcp_github',
            redirectUrl,
            options
        );

        await expect(provider.clientInformation()).rejects.toThrow(
            'The Haus Server GitHub OAuth client is unavailable.'
        );
    });

    test('an existing connection uses a rotated Server client and never stores it', async () => {
        const runtime = fakeRuntime('github', githubMcpUrl, {
            ...emptySecret(),
            clientInformation: { client_id: 'github-client', client_secret: 'stale-secret' },
            tokens: { access_token: 'gho_old', token_type: 'bearer' },
        });
        const before = await createMcpOAuthProvider(runtime, 'mcp_github', redirectUrl, options);
        expect(await before.clientInformation()).toEqual({
            client_id: 'github-client',
            client_secret: 'github-secret',
        });

        process.env.HAUS_GITHUB_APP_CLIENT_SECRET = 'rotated-secret';
        const after = await createMcpOAuthProvider(runtime, 'mcp_github', redirectUrl, options);
        expect(await after.clientInformation()).toEqual({
            client_id: 'github-client',
            client_secret: 'rotated-secret',
        });
        await after.saveTokens({ access_token: 'gho_new', token_type: 'bearer' });
        expect(JSON.stringify(runtime.storedSecret())).not.toContain('rotated-secret');
        expect(runtime.storedSecret().configuredClientInformation).toBeUndefined();
    });

    test('a live client sends the user token another writer refreshed', async () => {
        const runtime = fakeRuntime('github', githubMcpUrl, {
            ...emptySecret(),
            tokens: { access_token: 'ghu_old', refresh_token: 'ghr_old', token_type: 'bearer' },
        });
        const provider = await createMcpOAuthProvider(runtime, 'mcp_github', redirectUrl, options);
        expect((await provider.tokens())?.access_token).toBe('ghu_old');

        await runtime.writeSecret('mcp_github', {
            ...runtime.storedSecret(),
            tokens: { access_token: 'ghu_new', refresh_token: 'ghr_new', token_type: 'bearer' },
        });

        expect(await provider.tokens()).toMatchObject({
            access_token: 'ghu_new',
            refresh_token: 'ghr_new',
        });
    });

    test('only an approved authorization server and the endpoints it declares are reachable', async () => {
        const issuer = serve({ '/token': { token: 'issued' } });
        const declaredTokens = issuer.replace('127.0.0.1', 'localhost');
        const provider = await createMcpOAuthProvider(
            fakeRuntime('merchbase', `${issuer}/mcp`, {
                ...emptySecret(),
                approvedAuthorizationServerOrigins: [issuer],
                discoveryState: {
                    authorizationServerMetadata: { token_endpoint: `${declaredTokens}/token` },
                    authorizationServerUrl: issuer,
                },
            }),
            'mcp_custom',
            redirectUrl,
            options
        );

        expect(await (await provider.fetch(`${declaredTokens}/token`)).json()).toEqual({
            token: 'issued',
        });
        await expect(provider.fetch(`${declaredTokens}/unrelated`)).rejects.toThrow(
            `Confirm ${declaredTokens}`
        );
        await expect(
            provider.redirectToAuthorization(new URL('https://unapproved.example.test/authorize'))
        ).rejects.toThrow('Confirm https://unapproved.example.test');
    });

    test('GitHub sign-in sends the App client through PKCE and leaves it off the stored secret', async () => {
        const origin = serveGithubDiscovery();
        const runtime = fakeRuntime('github', `${origin}/mcp/`, {
            ...emptySecret(),
            approvedAuthorizationServerOrigins: [origin],
        });

        const result = await startMcpAuthorization(runtime, {
            allowAuthorizationServerOrigin: false,
            connectionId: 'mcp_github',
            redirectUrl,
            routingState: 'state-1',
        });

        if (result.status !== 'ready') {
            throw new Error(`Expected a ready authorization, got ${result.status}.`);
        }
        const url = new URL(result.authorizationUrl);
        expect(url.origin + url.pathname).toBe(`${origin}/login/oauth/authorize`);
        expect(url.searchParams.get('client_id')).toBe('github-client');
        expect(url.searchParams.has('scope')).toBe(false);
        expect(url.searchParams.get('code_challenge_method')).toBe('S256');
        expect(url.searchParams.get('redirect_uri')).toBe(redirectUrl);
        expect(runtime.storedSecret().clientInformation).toBeUndefined();
        expect(runtime.storedSecret().clientInformationIssuer).toBe(`${origin}/login/oauth`);
        expect(JSON.stringify(runtime.storedSecret())).not.toContain('github-secret');
    });
});

function fakeRuntime(preset: McpPreset, url: string, initial: McpSecret = emptySecret()) {
    let secret = initial;
    return {
        readConnection: async () => ({ auth: 'oauth', preset, url }),
        readSecret: async () => secret,
        storedSecret: () => secret,
        writeSecret: async (_id: string, next: McpSecret) => {
            secret = next;
        },
    } as unknown as McpRuntime & { storedSecret(): McpSecret };
}

function serve(documents: Record<string, unknown>) {
    const server = Bun.serve({
        fetch(request) {
            const document = documents[new URL(request.url).pathname];
            return document ? Response.json(document) : new Response('Not Found', { status: 404 });
        },
        hostname: '127.0.0.1',
        port: 0,
    });
    servers.push(server);
    return `http://127.0.0.1:${server.port}`;
}

function serveGithubDiscovery() {
    const documents: Record<string, unknown> = {};
    const origin = serve(documents);
    documents['/.well-known/oauth-protected-resource/mcp'] = {
        authorization_servers: [`${origin}/login/oauth`],
        resource: `${origin}/mcp`,
        scopes_supported: ['repo', 'read:org', 'write:packages', 'gist', 'notifications'],
    };
    documents['/.well-known/oauth-authorization-server/login/oauth'] = {
        authorization_endpoint: `${origin}/login/oauth/authorize`,
        code_challenge_methods_supported: ['S256'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        issuer: `${origin}/login/oauth`,
        response_types_supported: ['code'],
        token_endpoint: `${origin}/login/oauth/access_token`,
    };
    return origin;
}
