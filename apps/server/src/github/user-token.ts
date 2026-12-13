import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { HausDatabase } from '../postgres/connection.ts';
import { mcpConnectionsTable, mcpSecretsTable } from '../postgres/schema.ts';
import {
    configuredOAuthClient,
    configuredOAuthClientInformation,
} from '../server-mcp/oauth-clients.ts';
import { GithubApiError, type GithubApiTransport } from './github-api.ts';
import { GithubAppUnavailableError, GithubSignInRequiredError } from './github-errors.ts';

const githubTokenUrl = 'https://github.com/login/oauth/access_token';

export interface GithubUserTokenDependencies {
    db: HausDatabase;
    transport?: GithubApiTransport;
}

const storedTokensSchema = z.looseObject({
    access_token: z.unknown().optional(),
    refresh_token: z.unknown().optional(),
});

type StoredTokens = z.infer<typeof storedTokensSchema>;

export async function withGithubUserToken<T>(
    dependencies: GithubUserTokenDependencies,
    connection: { connectionId: string; serverId: string },
    run: (token: string) => Promise<T>
) {
    const token = await readAccessToken(dependencies.db, connection);
    try {
        return await run(token);
    } catch (cause) {
        if (!(cause instanceof GithubApiError && cause.status === 401)) {
            throw cause;
        }
    }
    return await run(await refreshGithubUserToken(dependencies, connection, token));
}

const refreshesInFlight = new Map<string, Promise<string>>();

export async function refreshGithubUserToken(
    dependencies: GithubUserTokenDependencies,
    connection: { connectionId: string; serverId: string },
    staleAccessToken: string
) {
    const running = refreshesInFlight.get(connection.connectionId);
    if (running) {
        return await running;
    }
    const refresh = exchangeRefreshToken(dependencies, connection, staleAccessToken).finally(() => {
        refreshesInFlight.delete(connection.connectionId);
    });
    refreshesInFlight.set(connection.connectionId, refresh);
    return await refresh;
}

async function exchangeRefreshToken(
    dependencies: GithubUserTokenDependencies,
    connection: { connectionId: string; serverId: string },
    staleAccessToken: string
) {
    const stored = await readStoredTokens(dependencies.db, connection);
    if (isTokenText(stored.access_token) && stored.access_token !== staleAccessToken) {
        return stored.access_token;
    }
    if (!isTokenText(stored.refresh_token)) {
        throw new GithubSignInRequiredError();
    }
    const answer = await requestRefresh(dependencies.transport, stored.refresh_token);
    if (!(answer && isTokenText(answer.access_token))) {
        const latest = await readStoredTokens(dependencies.db, connection);
        if (isTokenText(latest.access_token) && latest.access_token !== staleAccessToken) {
            return latest.access_token;
        }
        throw new GithubSignInRequiredError();
    }
    return await writeTokensIfUnchanged(dependencies.db, connection.connectionId, {
        accessToken: answer.access_token,
        next: { ...stored, ...answer },
        refreshed: stored.refresh_token,
    });
}

async function requestRefresh(transport: GithubApiTransport | undefined, refreshToken: string) {
    const client = configuredOAuthClient('github');
    if (!client) {
        throw new GithubAppUnavailableError();
    }
    let information: { client_id: string; client_secret?: string };
    try {
        information = configuredOAuthClientInformation(client);
    } catch {
        throw new GithubAppUnavailableError();
    }
    let response: Response;
    try {
        response = await (transport?.fetch ?? fetch)(githubTokenUrl, {
            body: new URLSearchParams({
                client_id: information.client_id,
                client_secret: information.client_secret ?? '',
                grant_type: 'refresh_token',
                refresh_token: refreshToken,
            }),
            headers: {
                accept: 'application/json',
                'content-type': 'application/x-www-form-urlencoded',
            },
            method: 'POST',
        });
    } catch (cause) {
        throw new GithubApiError(
            'retryable',
            null,
            `GitHub token refresh failed: ${String(cause)}`
        );
    }
    if (response.status === 429 || response.status >= 500) {
        throw new GithubApiError('retryable', response.status, 'GitHub token refresh failed.');
    }
    if (!response.ok) {
        return null;
    }
    const body = storedTokensSchema.safeParse(await response.json());
    return body.success && isTokenText(body.data.access_token) ? withoutUndefined(body.data) : null;
}

async function readAccessToken(
    db: HausDatabase,
    connection: { connectionId: string; serverId: string }
) {
    const tokens = await readStoredTokens(db, connection);
    if (!isTokenText(tokens.access_token)) {
        throw new GithubSignInRequiredError();
    }
    return tokens.access_token;
}

async function readStoredTokens(
    db: HausDatabase,
    connection: { connectionId: string; serverId: string }
) {
    const [row] = await db
        .select({ connected: mcpConnectionsTable.connected, secret: mcpSecretsTable.secret })
        .from(mcpConnectionsTable)
        .leftJoin(mcpSecretsTable, eq(mcpSecretsTable.connectionId, mcpConnectionsTable.id))
        .where(
            and(
                eq(mcpConnectionsTable.serverId, connection.serverId),
                eq(mcpConnectionsTable.id, connection.connectionId),
                eq(mcpConnectionsTable.preset, 'github')
            )
        )
        .limit(1);
    if (!row?.connected) {
        throw new GithubSignInRequiredError();
    }
    const tokens = storedTokensSchema.safeParse(row.secret?.tokens);
    const stored: StoredTokens = tokens.success ? tokens.data : {};
    return stored;
}

async function writeTokensIfUnchanged(
    db: HausDatabase,
    connectionId: string,
    input: { accessToken: string; next: StoredTokens; refreshed: string }
) {
    return await db.transaction(async (tx) => {
        const [row] = await tx
            .select({ secret: mcpSecretsTable.secret })
            .from(mcpSecretsTable)
            .where(eq(mcpSecretsTable.connectionId, connectionId))
            .for('update');
        if (!row) {
            throw new GithubSignInRequiredError();
        }
        const tokens = storedTokensSchema.safeParse(row.secret.tokens);
        const current = tokens.success ? tokens.data : undefined;
        if (current?.refresh_token !== input.refreshed) {
            if (!isTokenText(current?.access_token)) {
                throw new GithubSignInRequiredError();
            }
            return current.access_token;
        }
        await tx
            .update(mcpSecretsTable)
            .set({
                secret: { ...row.secret, tokens: input.next },
                updatedAt: new Date(),
            })
            .where(eq(mcpSecretsTable.connectionId, connectionId));
        return input.accessToken;
    });
}

function withoutUndefined(value: StoredTokens) {
    return Object.fromEntries(Object.entries(value).filter(([, entry]) => entry !== undefined));
}

function isTokenText(token: unknown): token is string {
    return typeof token === 'string';
}
