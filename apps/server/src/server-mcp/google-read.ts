import { and, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    projectMcpConnectionGrantsTable as grants,
    mcpConnectionsTable as connections,
} from '../postgres/schema.ts';
import { readMcpSecret } from './connection-secret.ts';
import { McpDeniedError } from './errors.ts';
import { configuredOAuthClient, configuredOAuthClientInformation } from './oauth-clients.ts';
import { agentProjectId, type AgentScope } from './project-grants.ts';

const roots = {
    gmail: 'https://gmail.googleapis.com/gmail/v1/users/me/',
    'google-calendar': 'https://www.googleapis.com/calendar/v3/calendars/primary/',
};
export type GoogleRead = (path: string, query?: Record<string, string>) => Promise<unknown>;
type Service = keyof typeof roots;
const maxBytes = 9 * 1024 * 1024;

export async function googleReader(
    db: HausDatabase,
    scope: AgentScope,
    id: string,
    service: Service,
    signal: AbortSignal
) {
    const access = async () => {
        const [grant] = await db
            .select({
                key: sql<string>`${grants.projectId} || ':' || extract(epoch from ${grants.createdAt})::text`,
            })
            .from(grants)
            .innerJoin(
                connections,
                and(
                    eq(connections.id, grants.connectionId),
                    eq(connections.serverId, grants.serverId)
                )
            )
            .where(
                and(
                    eq(grants.connectionId, id),
                    eq(grants.serverId, scope.serverId),
                    eq(grants.projectId, agentProjectId(scope)),
                    eq(connections.connected, true),
                    eq(connections.preset, service)
                )
            );
        if (!grant) {
            throw new McpDeniedError('This Project no longer has access to the Google account.');
        }
        const { googleAccount, tokens } = await readMcpSecret(db, id);
        if (!googleAccount || typeof tokens?.access_token !== 'string') {
            throw new McpDeniedError('Reconnect the Google account in Haus.');
        }
        return {
            binding: JSON.stringify([id, grant.key, googleAccount.generation]),
            operator: googleAccount.operatorId,
            token: tokens.access_token,
            refresh: tokens.refresh_token,
        };
    };
    const initial = await access();
    const verify = async () => {
        signal.throwIfAborted();
        if ((await access()).binding !== initial.binding) {
            throw new McpDeniedError('Google account or Project access changed. Start a new read.');
        }
    };
    let token = initial.token;
    const read: GoogleRead = async (path, query) => {
        const url = new URL(path, roots[service]);
        if (!url.href.startsWith(roots[service])) {
            throw new Error('Invalid Google resource.');
        }
        url.search = new URLSearchParams(query).toString();
        const get = async () => {
            await verify();
            return await fetch(url, {
                signal,
                redirect: 'error',
                headers: { authorization: 'Bearer ' + token },
            });
        };
        let response = await get();
        if (response.status === 401 && typeof initial.refresh === 'string') {
            await response.body?.cancel();
            await verify();
            token = await refresh(service, initial.refresh, signal);
            response = await get();
        }
        const result = await readJson(response);
        await verify();
        return result;
    };
    return { read, verify, binding: initial.binding, operator: initial.operator };
}

async function refresh(service: Service, refreshToken: string, signal: AbortSignal) {
    const config = configuredOAuthClient(service);
    if (!config) {
        throw new Error('Missing Google OAuth configuration.');
    }
    const response = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        signal,
        redirect: 'error',
        body: new URLSearchParams({
            ...configuredOAuthClientInformation(config),
            grant_type: 'refresh_token',
            refresh_token: refreshToken,
        }),
    });
    return z.object({ access_token: z.string().min(1) }).parse(await readJson(response))
        .access_token;
}

async function readJson(response: Response) {
    if (!response.ok || !response.body) {
        await response.body?.cancel();
        throw new Error('Google read failed (HTTP ' + response.status + ').');
    }
    const parts: Uint8Array[] = [];
    let size = 0;
    for await (const chunk of response.body) {
        size += chunk.length;
        if (size > maxBytes) {
            throw new Error('Google response exceeds 9 MiB.');
        }
        parts.push(chunk);
    }
    return JSON.parse(Buffer.concat(parts).toString('utf8')) as unknown;
}
