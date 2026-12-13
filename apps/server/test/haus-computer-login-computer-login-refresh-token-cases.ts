import { expect, test } from 'bun:test';
import {
    type ComputerLoginSession,
    completeLogin,
    createLoginSession,
    postLoginRoute,
} from './haus-computer-login.fixture.ts';
import { startHausServerHarness } from './haus-server-harness.ts';

export function registerComputerLoginRefreshTokenCases() {
    test('Computer login refresh-token reuse revokes the whole family', async () => {
        const harness = await startHausServerHarness();
        try {
            const session = await createLoginSession(harness, 'user_refresh_reuse');
            const first = await postLoginRoute(harness, '/computer/login/refresh', {
                refreshToken: session.refreshToken,
                sessionId: session.sessionId,
            });
            expect(first.status).toBe(200);
            const rotated = (await first.json()) as ComputerLoginSession;

            const reused = await postLoginRoute(harness, '/computer/login/refresh', {
                refreshToken: session.refreshToken,
                sessionId: session.sessionId,
            });
            expect(reused.status).toBe(409);
            expect(await reused.json()).toMatchObject({ code: 'computer_login_refresh_reused' });

            const sessionRows = await harness.sql`
            SELECT revoked_at FROM computer_login_sessions WHERE id = ${session.sessionId}
        `;
            expect(sessionRows[0]?.revoked_at).toBeInstanceOf(Date);
            const tokenRows = await harness.sql`
            SELECT revoked_at
            FROM computer_login_refresh_tokens
            WHERE session_id = ${session.sessionId}
        `;
            expect(tokenRows).toHaveLength(2);
            expect(tokenRows.every((row) => row.revoked_at instanceof Date)).toBe(true);

            const afterReuse = await postLoginRoute(harness, '/computer/login/refresh', {
                refreshToken: rotated.refreshToken,
                sessionId: session.sessionId,
            });
            expect(afterReuse.status).toBe(401);
            expect(await afterReuse.json()).toMatchObject({ code: 'computer_login_revoked' });
        } finally {
            await harness.close();
        }
    });

    test('Computer management authority is inspectable but cannot access Agent execution', async () => {
        const harness = await startHausServerHarness();
        try {
            const session = await createLoginSession(harness, 'user_management_scope');
            const inspected = await postLoginRoute(harness, '/computer/login/inspect', {
                accessToken: session.accessToken,
            });
            expect(inspected.status).toBe(200);
            expect(await inspected.json()).toEqual({
                accessTokenExpiresAt: session.accessTokenExpiresAt,
                origin: session.origin,
                refreshTokenExpiresAt: session.refreshTokenExpiresAt,
                scope: 'computer-management',
                sessionId: session.sessionId,
                status: 'active',
            });

            const agentSurface = await fetch(new URL('/api/agent/server', harness.url), {
                headers: { authorization: `Bearer ${session.accessToken}` },
            });
            expect(agentSurface.status).toBe(401);
            expect(await agentSurface.json()).toMatchObject({ code: 'MISSING_TOKEN' });
        } finally {
            await harness.close();
        }
    });

    test('Computer logout revokes idempotently and rejects a late persistence acknowledgement', async () => {
        const harness = await startHausServerHarness();
        try {
            const session = await createLoginSession(harness, 'user_logout', false);
            const revoked = await postLoginRoute(harness, '/computer/login/revoke', {
                refreshToken: session.refreshToken,
                sessionId: session.sessionId,
            });
            expect(revoked.status).toBe(200);
            expect(await revoked.json()).toEqual({ status: 'revoked' });

            const repeated = await postLoginRoute(harness, '/computer/login/revoke', {
                refreshToken: session.refreshToken,
                sessionId: session.sessionId,
            });
            expect(repeated.status).toBe(200);
            expect(await repeated.json()).toEqual({ status: 'revoked' });

            const completed = await completeLogin(harness, session.accessToken);
            expect(completed.status).toBe(401);
            expect(await completed.json()).toMatchObject({ code: 'computer_login_revoked' });
            const rows = await harness.sql`
            SELECT stored_at FROM computer_login_sessions WHERE id = ${session.sessionId}
        `;
            expect(rows[0]?.stored_at).toBeNull();
        } finally {
            await harness.close();
        }
    });
}
