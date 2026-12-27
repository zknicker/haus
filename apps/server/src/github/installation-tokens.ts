import * as z from 'zod';
import { GithubApiError, githubRequest } from './github-api.ts';
import type { GithubApp } from './github-app.ts';

const tokenRefreshMarginMs = 5 * 60_000;

const installationTokenSchema = z.object({
    expires_at: z.iso.datetime(),
    token: z.string().min(1),
});

export interface InstallationToken {
    expiresAt: number;
    token: string;
}

export interface InstallationTokenScope {
    permissions?: Record<string, 'read' | 'write'>;
    repositories: readonly string[];
}

export function createInstallationTokens(app: GithubApp, now: () => number = Date.now) {
    const cache = createTokenCache(
        (installationId: number) => mintInstallationToken(app, installationId),
        now
    );
    return {
        forget: (installationId: number) => cache.forget(String(installationId)),
        read: async (installationId: number) =>
            (await cache.read(String(installationId), installationId)).token,
    };
}

export function createScopedInstallationTokens(app: GithubApp, now: () => number = Date.now) {
    const cache = createTokenCache(
        (input: { installationId: number; scope: InstallationTokenScope }) =>
            mintInstallationToken(app, input.installationId, input.scope),
        now
    );
    const keyOf = (installationId: number, scope: InstallationTokenScope) =>
        JSON.stringify([installationId, scope]);
    return {
        forget: (installationId: number, scope: InstallationTokenScope) =>
            cache.forget(keyOf(installationId, scope)),
        read: (installationId: number, scope: InstallationTokenScope) =>
            cache.read(keyOf(installationId, scope), { installationId, scope }),
    };
}

type ScopedTokens = ReturnType<typeof createScopedInstallationTokens>;
const scopedTokens = new WeakMap<GithubApp, ScopedTokens>();

export function scopedTokensOf(app: GithubApp) {
    const held = scopedTokens.get(app);
    if (held) {
        return held;
    }
    const created = createScopedInstallationTokens(app);
    scopedTokens.set(app, created);
    return created;
}

export async function mintInstallationToken(
    app: GithubApp,
    installationId: number,
    scope?: InstallationTokenScope
) {
    const { body } = await githubRequest(
        {
            ...(scope
                ? {
                      body: {
                          ...(scope.permissions ? { permissions: scope.permissions } : {}),
                          repositories: [...scope.repositories],
                      },
                  }
                : {}),
            credential: { jwt: await app.signer.jwt(), kind: 'app' },
            method: 'POST',
            path: `/app/installations/${installationId}/access_tokens`,
        },
        app.transport
    );
    const parsed = installationTokenSchema.safeParse(body);
    if (!parsed.success) {
        throw new GithubApiError(
            'retryable',
            null,
            'GitHub sent an unreadable installation token.'
        );
    }
    const token: InstallationToken = {
        expiresAt: Date.parse(parsed.data.expires_at),
        token: parsed.data.token,
    };
    return token;
}

function createTokenCache<Input>(
    mint: (input: Input) => Promise<InstallationToken>,
    now: () => number
) {
    const cached = new Map<string, InstallationToken>();
    const minting = new Map<string, Promise<InstallationToken>>();
    return {
        forget(key: string) {
            cached.delete(key);
        },
        read(key: string, input: Input) {
            const held = cached.get(key);
            if (held && held.expiresAt - tokenRefreshMarginMs > now()) {
                return Promise.resolve(held);
            }
            const pending = minting.get(key);
            if (pending) {
                return pending;
            }
            const started = mint(input)
                .then((token) => {
                    cached.set(key, token);
                    return token;
                })
                .finally(() => minting.delete(key));
            minting.set(key, started);
            return started;
        },
    };
}
