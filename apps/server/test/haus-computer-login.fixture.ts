import { expect } from 'bun:test';
import { createHausClient } from './haus-client.ts';
import type { HausServerHarness } from './haus-server-harness.ts';

export interface DeviceGrant {
    deviceCode: string;
    expiresAt: string;
    pollingIntervalMs: number;
    userCode: string;
    verificationUrl: string;
}

export interface ComputerLoginSession {
    accessToken: string;
    accessTokenExpiresAt: string;
    origin: string;
    refreshToken: string;
    refreshTokenExpiresAt: string;
    sessionId: string;
}

export async function beginLogin(harness: HausServerHarness, purpose: 'login' | 'setup' = 'login') {
    const response = await fetch(new URL('/computer/login', harness.url), {
        body: JSON.stringify({ origin: harness.url.origin, purpose }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    expect(response.status).toBe(200);
    return (await response.json()) as DeviceGrant;
}

export async function pollLogin(harness: HausServerHarness, deviceCode: string) {
    return await fetch(new URL('/computer/login/poll', harness.url), {
        body: JSON.stringify({ deviceCode }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
}

export async function completeLogin(harness: HausServerHarness, accessToken: string) {
    return await fetch(new URL('/computer/login/complete', harness.url), {
        body: JSON.stringify({ accessToken }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
}

export async function createLoginSession(
    harness: HausServerHarness,
    subject: string,
    complete = true
) {
    const client = createHausClient(harness, await harness.humans.mintSessionToken(subject));
    try {
        const started = await beginLogin(harness);
        await client.trpc.computer.login.approve.mutate({ userCode: started.userCode });
        const exchanged = await pollLogin(harness, started.deviceCode);
        expect(exchanged.status).toBe(200);
        const session = (await exchanged.json()) as ComputerLoginSession & { status: string };
        expect(session.status).toBe('approved');
        if (complete) {
            const completed = await completeLogin(harness, session.accessToken);
            expect(completed.status).toBe(200);
        }
        return session;
    } finally {
        client.close();
    }
}

export async function postLoginRoute<Body>(harness: HausServerHarness, path: string, body: Body) {
    return await fetch(new URL(path, harness.url), {
        body: JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
}
