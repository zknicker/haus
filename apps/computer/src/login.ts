import { installEnterToOpenUrl, openUrlInBrowser } from './browser-handoff.ts';
import { stdoutRenderer } from './cli/render.ts';
import { normalizeHttpOrigin } from './haus-origin.ts';
import { canStartFreshLogin, type ComputerLoginSession, postJson } from './login-contract.ts';
import {
    completeComputerLogin,
    ensureComputerLoginSession,
    readComputerLoginSession,
    writeComputerLoginSession,
} from './login-session-store.ts';

export type { ComputerLoginSession } from './login-contract.ts';
export {
    completeComputerLogin,
    ensureComputerLoginSession,
    readComputerLoginSession,
    revokeComputerLoginSession,
    writeComputerLoginSession,
} from './login-session-store.ts';

interface ComputerLoginBeginResponse {
    deviceCode: string;
    expiresAt: string;
    pollingIntervalMs: number;
    userCode: string;
    verificationUrl: string;
}

interface ComputerLoginPendingResponse {
    pollingIntervalMs: number;
    status: 'pending';
}

interface ComputerLoginApprovedResponse extends ComputerLoginSession {
    status: 'approved';
}

type ComputerLoginPollResponse = ComputerLoginApprovedResponse | ComputerLoginPendingResponse;
export type ComputerLoginPurpose = 'login' | 'setup';

export async function runComputerLogin(options: {
    complete?: boolean;
    dataRoot: string;
    purpose?: ComputerLoginPurpose;
    replace?: boolean;
    serverOrigin: string;
}) {
    const origin = normalizeHttpOrigin(options.serverOrigin);
    const current = await readComputerLoginSession(options.dataRoot);
    if (current && !options.replace) {
        if (current.origin !== origin) {
            throw new Error(
                `Haus Computer is already signed in to ${current.origin}. Run "haus-computer login --replace" to use ${origin}.`
            );
        }
        try {
            const session = await ensureComputerLoginSession({
                dataRoot: options.dataRoot,
                session: current,
            });
            console.log(stdoutRenderer.ok('Reused the saved Haus Computer login.'));
            return session;
        } catch (cause) {
            if (!canStartFreshLogin(cause)) {
                throw cause;
            }
        }
    }
    const started = await postJson<ComputerLoginBeginResponse>(origin, '/computer/login', {
        origin,
        ...(options.purpose === 'setup' ? { purpose: options.purpose } : {}),
    });
    assertBeginResponse(started);

    const browserOpenEnabled = process.env.HAUS_COMPUTER_DISABLE_BROWSER_OPEN !== '1';
    const enterOpensBrowser = browserOpenEnabled && process.stdin.isTTY === true;
    let browserOpenRequested = false;
    if (browserOpenEnabled) {
        try {
            openUrlInBrowser(started.verificationUrl);
            browserOpenRequested = true;
        } catch {
            browserOpenRequested = false;
        }
    }

    console.log('Sign in Haus Computer:');
    console.log(`Verification URL: ${started.verificationUrl}`);
    console.log(`User code: ${started.userCode}`);
    console.log(
        browserOpenRequested
            ? enterOpensBrowser
                ? "Opened automatically. If it didn't open, press Enter to try again."
                : "Opened automatically. If it didn't open, use the URL above."
            : enterOpensBrowser
              ? 'Press Enter to open the URL, or open it manually.'
              : 'Open the URL above and enter the code if needed.'
    );

    const cleanupEnterToOpen = enterOpensBrowser
        ? installEnterToOpenUrl({ input: process.stdin, url: started.verificationUrl })
        : () => {};
    try {
        for (;;) {
            const result = await postJson<ComputerLoginPollResponse>(
                origin,
                '/computer/login/poll',
                {
                    deviceCode: started.deviceCode,
                }
            );
            assertPollResponse(result);
            if (result.status === 'approved') {
                assertOriginBoundSession(result, origin);
                const { status: _status, ...session } = result;
                await writeComputerLoginSession(options.dataRoot, session);
                if (options.complete !== false) {
                    await completeComputerLogin(session);
                    console.log(stdoutRenderer.ok('Haus Computer signed in.'));
                }
                return session;
            }
            await Bun.sleep(result.pollingIntervalMs);
        }
    } finally {
        cleanupEnterToOpen();
    }
}

export async function resolveComputerLogin(options: {
    allowLogin: boolean;
    complete?: boolean;
    dataRoot: string;
    purpose?: ComputerLoginPurpose;
    serverOrigin: string;
}) {
    const origin = normalizeHttpOrigin(options.serverOrigin);
    const current = await readComputerLoginSession(options.dataRoot);
    if (!current) {
        if (!options.allowLogin) {
            throw new Error('Haus Computer is not signed in. Run "haus-computer login" first.');
        }
        return await runComputerLogin({
            complete: options.complete,
            dataRoot: options.dataRoot,
            purpose: options.purpose,
            serverOrigin: origin,
        });
    }
    if (current.origin !== origin) {
        throw new Error(
            `Haus Computer is already signed in to ${current.origin}. Run "haus-computer login --replace" to use ${origin}.`
        );
    }
    try {
        return await ensureComputerLoginSession({
            dataRoot: options.dataRoot,
            session: current,
        });
    } catch (cause) {
        if (options.allowLogin && canStartFreshLogin(cause)) {
            return await runComputerLogin({
                complete: options.complete,
                dataRoot: options.dataRoot,
                purpose: options.purpose,
                replace: true,
                serverOrigin: origin,
            });
        }
        if (!options.allowLogin) {
            throw new Error(
                'The saved Haus Computer login could not be refreshed. Run "haus-computer login" again.'
            );
        }
        throw cause;
    }
}

function assertBeginResponse(
    value: ComputerLoginBeginResponse
): asserts value is ComputerLoginBeginResponse {
    if (
        typeof value.deviceCode !== 'string' ||
        typeof value.expiresAt !== 'string' ||
        !Number.isSafeInteger(value.pollingIntervalMs) ||
        value.pollingIntervalMs <= 0 ||
        typeof value.userCode !== 'string' ||
        typeof value.verificationUrl !== 'string'
    ) {
        throw new Error('Server returned an invalid Computer login grant.');
    }
}

function assertPollResponse(
    value: ComputerLoginPollResponse
): asserts value is ComputerLoginPollResponse {
    if (value.status === 'pending') {
        if (!Number.isSafeInteger(value.pollingIntervalMs) || value.pollingIntervalMs <= 0) {
            throw new Error('Server returned an invalid Computer login polling interval.');
        }
        return;
    }
    if (
        typeof value.accessToken !== 'string' ||
        typeof value.accessTokenExpiresAt !== 'string' ||
        typeof value.origin !== 'string' ||
        typeof value.refreshToken !== 'string' ||
        typeof value.refreshTokenExpiresAt !== 'string' ||
        typeof value.sessionId !== 'string'
    ) {
        throw new Error('Server returned an invalid Computer login session.');
    }
}

function assertOriginBoundSession(session: ComputerLoginApprovedResponse, requestedOrigin: string) {
    if (normalizeHttpOrigin(session.origin) !== requestedOrigin) {
        throw new Error('Server returned a Computer login session for another origin.');
    }
}
