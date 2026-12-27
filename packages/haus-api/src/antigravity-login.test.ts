import { expect, test } from 'bun:test';
import { googleSignInAnswer, googleSignInLinkSchema } from './antigravity-login.ts';
import {
    modelConnectionAddInputSchema,
    modelConnectionReplaceCredentialInputSchema,
} from './model-connection-settings.ts';
import { credentialFitsProvider, modelConnectionCredentialSchema } from './model-connections.ts';

const link =
    'https://accounts.google.com/o/oauth2/auth?client_id=c&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&state=state-1';
const page = 'https://antigravity.google/oauth-callback';

test('only a Google sign-in address is a link Haus shows', () => {
    expect(googleSignInLinkSchema.safeParse(link).success).toBe(true);
    for (const other of [
        link.replace('https:', 'http:'),
        link.replace('accounts.google.com', 'accounts.google.com.example.com'),
        link.replace('accounts.google.com', 'me@accounts.google.com'),
        link.replace('/o/oauth2/auth', '/logout'),
        link.replace('&state=state-1', ''),
        `${link} javascript:alert(1)`,
        'not a link',
    ]) {
        expect(googleSignInLinkSchema.safeParse(other).success).toBe(false);
    }
});

test("the answer is the code, or the address of the page that answers this sign-in's link", () => {
    expect(googleSignInAnswer(link, ' 4/0Ab_c-D.e~f \n')).toBe('4/0Ab_c-D.e~f');
    const landed = `${page}?state=state-1&code=4/abc&scope=email`;
    expect(googleSignInAnswer(link, landed)).toBe(landed);
    for (const other of [
        '',
        'two words',
        link,
        `${page}?state=another&code=4/abc`,
        `${page}?state=state-1&error=access_denied`,
        landed.replace('antigravity.google', 'antigravity.example.com'),
    ]) {
        expect(googleSignInAnswer(link, other)).toBeNull();
    }
});

test('a Google login fits only Gemini, names a plain folder, and nobody can paste one', () => {
    const credential = { kind: 'antigravity-login' as const, loginId: 'msi_1' };
    expect(modelConnectionCredentialSchema.safeParse(credential).success).toBe(true);
    expect(
        modelConnectionCredentialSchema.safeParse({ ...credential, loginId: '../other' }).success
    ).toBe(false);
    expect(credentialFitsProvider('gemini', credential)).toBe(true);
    expect(credentialFitsProvider('chatgpt', credential)).toBe(false);
    expect(
        modelConnectionAddInputSchema.safeParse({
            credential,
            label: 'Gemini',
            provider: 'gemini',
            serverId: 'srv_1',
        }).success
    ).toBe(false);
    expect(
        modelConnectionReplaceCredentialInputSchema.safeParse({
            connectionId: 'mcn_1',
            credential,
            serverId: 'srv_1',
        }).success
    ).toBe(false);
});
