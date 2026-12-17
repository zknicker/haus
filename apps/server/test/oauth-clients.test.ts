import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import type { McpPreset } from '@haus/api';
import type { JSONObject } from '@modelcontextprotocol/client';
import { emptySecret, type McpSecret } from '../src/server-mcp/connection-secret.ts';
import { startMcpAuthorization } from '../src/server-mcp/oauth-sign-in.ts';
import { createMcpOAuthProvider } from '../src/server-mcp/oauth.ts';
import { createOAuthFixture } from './oauth-client.fixture.ts';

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
let fixture: Awaited<ReturnType<typeof createOAuthFixture>>;

beforeAll(async () => {
    fixture = await createOAuthFixture();
});

afterAll(async () => {
    await fixture?.close();
});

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
    test.each([
        ['merchbase', 'https://mcp.merchbase.co/mcp'],
        ['rankwrangler', 'https://rankwrangler.merchbase.co/mcp'],
        ['merchbase-atlas', 'https://atlas.merchbase.co/mcp'],
        ['handmade', 'https://handmade.merchbase.co/mcp'],
        ['merchbase-fulfillment', 'https://fulfillment.merchbase.co/mcp/printful'],
        ['tmterminal', 'https://tmterminal.merchbase.co/mcp'],
    ] as const)('%s discovers OAuth without preset identity scopes', async (preset, url) => {
        const provider = await providerFor(preset, url);

        expect(await provider.clientInformation()).toBeUndefined();
        expect(provider.clientMetadata).toMatchObject({
            redirect_uris: [redirectUrl],
            token_endpoint_auth_method: 'none',
        });
        expect(provider.clientMetadata.scope).toBeUndefined();
    });

    test.each([
        ['github', githubMcpUrl, 'github-client', 'github-secret', 'client_secret_post', undefined],
        [
            'google-calendar',
            'https://calendarmcp.googleapis.com/mcp/v1',
            'google-client',
            'google-secret',
            'client_secret_basic',
            [
                'calendar.calendarlist.readonly',
                'calendar.events.freebusy',
                'calendar.events.readonly',
                'calendar.events',
            ]
                .map((s) => 'https://www.googleapis.com/auth/' + s)
                .join(' '),
        ],
        [
            'gmail',
            'https://gmailmcp.googleapis.com/mcp/v1',
            'google-client',
            'google-secret',
            'client_secret_basic',
            ['gmail.readonly', 'gmail.compose', 'gmail.modify']
                .map((s) => 'https://www.googleapis.com/auth/' + s)
                .join(' '),
        ],
    ] as const)(
        '%s presents the Server client from the environment',
        async (preset, url, id, secret, method, scope) => {
            const provider = await providerFor(preset, url);

            expect(await provider.clientInformation()).toEqual({
                client_id: id,
                client_secret: secret,
            });
            expect(provider.clientMetadata.token_endpoint_auth_method).toBe(method);
            expect(provider.clientMetadata.scope).toBe(scope);
        }
    );

    test('Google explicitly asks for offline consent and binds the approving person at sign-in', async () => {
        const id = await fixture.seed('gmail', 'https://gmailmcp.googleapis.com/mcp/v1');
        const redirect = new URL('https://accounts.google.com/o/oauth2/v2/auth');
        const provider = await createMcpOAuthProvider(fixture.runtime, id, redirectUrl, {
            ...options,
            operatorId: 'u_test',
        });
        await provider.redirectToAuthorization(redirect);
        expect(redirect.searchParams.get('prompt')).toContain('consent');
        expect(redirect.searchParams.get('access_type')).toBe('offline');
        await provider.saveTokens({ access_token: 'test', token_type: 'bearer' });
        const before = (await fixture.runtime.readSecret(id)).googleAccount;
        expect(before?.operatorId).toBe('u_test');
        await provider.saveTokens({ access_token: 'second', token_type: 'bearer' });
        expect((await fixture.runtime.readSecret(id)).googleAccount?.generation).not.toBe(
            before?.generation
        );
    });

    test('a missing GitHub client reports the connection unavailable', async () => {
        process.env.HAUS_GITHUB_APP_CLIENT_SECRET = '';
        const provider = await providerFor('github', githubMcpUrl);

        await expect(provider.clientInformation()).rejects.toThrow(
            'The Haus Server GitHub OAuth client is unavailable.'
        );
    });

    test('an existing connection uses a rotated Server client and never stores it', async () => {
        const connectionId = await fixture.seed('github', githubMcpUrl, {
            ...emptySecret(),
            clientInformation: { client_id: 'github-client', client_secret: 'stale-secret' },
            tokens: { access_token: 'gho_old', token_type: 'bearer' },
        });
        const before = await createMcpOAuthProvider(
            fixture.runtime,
            connectionId,
            redirectUrl,
            options
        );
        expect(await before.clientInformation()).toEqual({
            client_id: 'github-client',
            client_secret: 'github-secret',
        });

        process.env.HAUS_GITHUB_APP_CLIENT_SECRET = 'rotated-secret';
        const after = await createMcpOAuthProvider(
            fixture.runtime,
            connectionId,
            redirectUrl,
            options
        );
        expect(await after.clientInformation()).toEqual({
            client_id: 'github-client',
            client_secret: 'rotated-secret',
        });
        await after.saveTokens({ access_token: 'gho_new', token_type: 'bearer' });
        expect(JSON.stringify(await fixture.runtime.readSecret(connectionId))).not.toContain(
            'rotated-secret'
        );
        expect(
            (await fixture.runtime.readSecret(connectionId)).configuredClientInformation
        ).toBeUndefined();
    });

    test('a live client sends the user token another writer refreshed', async () => {
        const connectionId = await fixture.seed('github', githubMcpUrl, {
            ...emptySecret(),
            tokens: { access_token: 'ghu_old', refresh_token: 'ghr_old', token_type: 'bearer' },
        });
        const provider = await createMcpOAuthProvider(
            fixture.runtime,
            connectionId,
            redirectUrl,
            options
        );
        expect((await provider.tokens())?.access_token).toBe('ghu_old');

        await fixture.runtime.writeSecret(connectionId, {
            ...(await fixture.runtime.readSecret(connectionId)),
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
        const provider = await providerFor('merchbase', `${issuer}/mcp`, {
            ...emptySecret(),
            approvedAuthorizationServerOrigins: [issuer],
            discoveryState: {
                authorizationServerMetadata: {
                    authorization_endpoint: `${declaredTokens}/authorize`,
                    issuer,
                    response_types_supported: ['code'],
                    token_endpoint: `${declaredTokens}/token`,
                },
                authorizationServerUrl: issuer,
            },
        });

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
        const connectionId = await fixture.seed('github', `${origin}/mcp/`, {
            ...emptySecret(),
            approvedAuthorizationServerOrigins: [origin],
        });

        const result = await startMcpAuthorization(fixture.runtime, {
            allowAuthorizationServerOrigin: false,
            connectionId,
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
        expect((await fixture.runtime.readSecret(connectionId)).clientInformation).toBeUndefined();
        expect((await fixture.runtime.readSecret(connectionId)).clientInformationIssuer).toBe(
            `${origin}/login/oauth`
        );
        const provider = await createMcpOAuthProvider(
            fixture.runtime,
            connectionId,
            redirectUrl,
            options
        );
        expect(await provider.clientInformation()).toMatchObject({
            issuer: `${origin}/login/oauth`,
        });
        expect(JSON.stringify(await fixture.runtime.readSecret(connectionId))).not.toContain(
            'github-secret'
        );
    });
});

async function providerFor(preset: McpPreset, url: string, initial?: McpSecret) {
    const connectionId = await fixture.seed(preset, url, initial);
    return await createMcpOAuthProvider(fixture.runtime, connectionId, redirectUrl, options);
}

function serve(documents: Record<string, JSONObject>) {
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
    const documents: Record<string, JSONObject> = {};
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
