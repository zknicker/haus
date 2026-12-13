import { randomBytes } from 'node:crypto';
import { chmod, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { normalizeHttpOrigin } from './haus-origin.ts';
import {
    type ComputerLoginSession,
    postJson,
    isAccessToken,
    isRefreshToken,
    isSessionId,
} from './login-contract.ts';

const loginSessionFilename = 'login.json';

interface ComputerLoginRefreshResponse extends ComputerLoginSession {
    status: 'refreshed';
}

interface ComputerLoginRevokeResponse {
    status: 'revoked';
}

interface ComputerLoginCompletedResponse {
    status: 'completed';
}

export async function completeComputerLogin(session: ComputerLoginSession) {
    const completed = await postJson<ComputerLoginCompletedResponse>(
        session.origin,
        '/computer/login/complete',
        { accessToken: session.accessToken }
    );
    if (completed.status !== 'completed') {
        throw new Error('Server returned an invalid Computer login completion.');
    }
}

export async function readComputerLoginSession(dataRoot: string) {
    try {
        const value = JSON.parse(
            await Bun.file(join(dataRoot, loginSessionFilename)).text()
        ) as Partial<ComputerLoginSession>;
        if (
            typeof value.accessToken !== 'string' ||
            typeof value.accessTokenExpiresAt !== 'string' ||
            typeof value.origin !== 'string' ||
            typeof value.refreshToken !== 'string' ||
            typeof value.refreshTokenExpiresAt !== 'string' ||
            typeof value.sessionId !== 'string' ||
            !isAccessToken(value.accessToken) ||
            !isRefreshToken(value.refreshToken) ||
            !isSessionId(value.sessionId)
        ) {
            return null;
        }
        const origin = normalizeHttpOrigin(value.origin);
        if (
            !(
                Number.isFinite(Date.parse(value.accessTokenExpiresAt)) &&
                Number.isFinite(Date.parse(value.refreshTokenExpiresAt))
            )
        ) {
            return null;
        }
        return {
            accessToken: value.accessToken,
            accessTokenExpiresAt: value.accessTokenExpiresAt,
            origin,
            refreshToken: value.refreshToken,
            refreshTokenExpiresAt: value.refreshTokenExpiresAt,
            sessionId: value.sessionId,
        } satisfies ComputerLoginSession | null;
    } catch {
        return null;
    }
}

export async function ensureComputerLoginSession(options: {
    dataRoot: string;
    session: ComputerLoginSession;
}) {
    if (Date.parse(options.session.accessTokenExpiresAt) > Date.now()) {
        return options.session;
    }
    const refreshed = await postJson<ComputerLoginRefreshResponse>(
        options.session.origin,
        '/computer/login/refresh',
        {
            refreshToken: options.session.refreshToken,
            sessionId: options.session.sessionId,
        }
    );
    assertRefreshResponse(refreshed, options.session);
    const { status: _status, ...refreshedSession } = refreshed;
    const session = { ...refreshedSession, origin: normalizeHttpOrigin(refreshedSession.origin) };
    await writeComputerLoginSession(options.dataRoot, session);
    return session;
}

export async function revokeComputerLoginSession(session: ComputerLoginSession) {
    const revoked = await postJson<ComputerLoginRevokeResponse>(
        session.origin,
        '/computer/login/revoke',
        {
            refreshToken: session.refreshToken,
            sessionId: session.sessionId,
        }
    );
    if (revoked.status !== 'revoked') {
        throw new Error('Server returned an invalid Computer login revocation.');
    }
    return revoked;
}

export async function writeComputerLoginSession(dataRoot: string, session: ComputerLoginSession) {
    await mkdir(dataRoot, { mode: 0o700, recursive: true });
    await chmod(dataRoot, 0o700);
    const destination = join(dataRoot, loginSessionFilename);
    const temporary = `${destination}.${randomBytes(8).toString('hex')}.tmp`;
    try {
        await writeFile(temporary, `${JSON.stringify(session)}\n`, { mode: 0o600 });
        await chmod(temporary, 0o600);
        await rename(temporary, destination);
    } finally {
        await rm(temporary, { force: true });
    }
    return destination;
}

function assertRefreshResponse(
    value: ComputerLoginRefreshResponse,
    previous: ComputerLoginSession
): asserts value is ComputerLoginRefreshResponse {
    if (
        value.status !== 'refreshed' ||
        !isAccessToken(value.accessToken) ||
        !isRefreshToken(value.refreshToken) ||
        !isSessionId(value.sessionId) ||
        value.sessionId !== previous.sessionId ||
        normalizeHttpOrigin(value.origin) !== previous.origin ||
        !Number.isFinite(Date.parse(value.accessTokenExpiresAt)) ||
        !Number.isFinite(Date.parse(value.refreshTokenExpiresAt))
    ) {
        throw new Error('Server returned an invalid refreshed Computer login session.');
    }
}
