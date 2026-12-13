export interface ComputerLoginSession {
    accessToken: string;
    accessTokenExpiresAt: string;
    origin: string;
    refreshToken: string;
    refreshTokenExpiresAt: string;
    sessionId: string;
}

class ComputerLoginRequestError extends Error {
    constructor(
        message: string,
        readonly code: string | undefined,
        readonly status: number
    ) {
        super(message);
        this.name = 'ComputerLoginRequestError';
    }
}

export async function postJson<Response>(origin: string, path: string, body: object) {
    const response = await fetch(new URL(path, origin), {
        body: JSON.stringify(body),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
        redirect: 'error',
    });
    let payload: Response & { code?: string; error?: string };
    try {
        payload = (await response.json()) as Response & { code?: string; error?: string };
    } catch {
        payload = {} as Response & { code?: string; error?: string };
    }
    if (!response.ok) {
        throw new ComputerLoginRequestError(
            payload.error ?? 'Computer login was rejected.',
            payload.code,
            response.status
        );
    }
    return payload;
}

export function canStartFreshLogin(cause: unknown) {
    return (
        cause instanceof ComputerLoginRequestError && (cause.status === 401 || cause.status === 409)
    );
}

export function isAccessToken(value: string) {
    return /^gcl_at_[A-Za-z0-9_-]{43}$/u.test(value);
}

export function isRefreshToken(value: string) {
    return /^gcl_rt_[A-Za-z0-9_-]{43}$/u.test(value);
}

export function isSessionId(value: string) {
    return /^cls_[A-Za-z0-9_-]{16}$/u.test(value);
}
