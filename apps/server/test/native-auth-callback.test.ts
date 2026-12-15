import { afterAll, beforeAll, expect, test } from 'bun:test';
import {
    cloudflareAuthResource,
    cloudflareNativeClientId,
} from '../src/identity/cloudflare-access.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

const nativeChallenge = 'A'.repeat(43);
const metadata = {
    authorization_endpoint:
        'https://thearcade.cloudflareaccess.com/cdn-cgi/access/oauth/authorization',
    code_challenge_methods_supported: ['S256'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    issuer: 'https://thearcade.cloudflareaccess.com',
    revocation_endpoint: 'https://thearcade.cloudflareaccess.com/cdn-cgi/access/oauth/revoke',
    response_types_supported: ['code'],
    token_endpoint: 'https://thearcade.cloudflareaccess.com/cdn-cgi/access/oauth/token',
    token_endpoint_auth_methods_supported: ['none'],
};

let harness: HausServerHarness;
beforeAll(async () => {
    harness = await startHausServerHarness({
        cloudflareOAuthMetadataFetch: async () => Response.json(metadata),
    });
});
afterAll(async () => {
    await harness.close();
});

test.each(['desktop', 'ios'])(
    '%s broker binds PKCE and state to one callback and consumes it once',
    async (client) => {
        const redirectUri = 'haus://sso-callback';
        const nativeState = 'native-state-&-from-client';
        const start = await fetch(
            new URL(
                `/auth/start?client=${client}&redirectUri=${encodeURIComponent(redirectUri)}` +
                    `&state=${encodeURIComponent(nativeState)}&codeChallenge=${nativeChallenge}` +
                    '&switchAccount=true',
                harness.url
            ),
            { redirect: 'manual' }
        );
        expect(start.status).toBe(302);
        const authorization = new URL(start.headers.get('location') ?? '');
        expect(authorization).toMatchObject({
            origin: 'https://thearcade.cloudflareaccess.com',
            pathname: '/cdn-cgi/access/oauth/authorization',
        });
        expect(authorization.searchParams.get('client_id')).toBe(cloudflareNativeClientId);
        expect(authorization.searchParams.get('redirect_uri')).toBe(
            'https://haus.chat/auth/callback'
        );
        expect(authorization.searchParams.get('resource')).toBe(cloudflareAuthResource);
        expect(authorization.searchParams.get('code_challenge')).toBe(nativeChallenge);
        expect(authorization.searchParams.get('code_challenge_method')).toBe('S256');
        const serverState = authorization.searchParams.get('state');
        expect(serverState).toBeTruthy();

        const wrongState = await fetch(
            new URL('/auth/callback?code=one-time-code&state=wrong-state', harness.url),
            { redirect: 'manual' }
        );
        expect(wrongState.status).toBe(400);

        const callback = await fetch(
            new URL(
                `/auth/callback?code=${encodeURIComponent('one-time-code')}` +
                    `&state=${encodeURIComponent(serverState ?? '')}`,
                harness.url
            ),
            { redirect: 'manual' }
        );
        expect(callback.headers.get('cache-control')).toBe('no-store');
        let forwarded: URL;
        if (client === 'desktop') {
            expect(callback.status).toBe(200);
            expect(callback.headers.has('location')).toBe(false);
            expect(callback.headers.get('content-type')).toContain('text/html');
            const html = await callback.text();
            const href = /href="([^"]+)">Open Haus<\/a>/u.exec(html)?.[1];
            forwarded = new URL(href?.replaceAll('&amp;', '&') ?? '');
        } else {
            expect(callback.status).toBe(302);
            forwarded = new URL(callback.headers.get('location') ?? '');
        }
        expect(forwarded.protocol).toBe('haus:');
        expect(forwarded.hostname).toBe('sso-callback');
        expect(forwarded.searchParams.get('code')).toBe('one-time-code');
        expect(forwarded.searchParams.get('state')).toBe(nativeState);
        expect(callback.headers.get('referrer-policy')).toBe('no-referrer');

        const replay = await fetch(
            new URL(
                `/auth/callback?code=${encodeURIComponent('one-time-code')}` +
                    `&state=${encodeURIComponent(serverState ?? '')}`,
                harness.url
            ),
            { redirect: 'manual' }
        );
        expect(replay.status).toBe(400);
    }
);
