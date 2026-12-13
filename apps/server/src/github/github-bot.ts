import { and, eq, ne, sql } from 'drizzle-orm';
import * as z from 'zod';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubInstallationsTable } from '../postgres/schema.ts';
import type { GithubApp } from './github-app.ts';
import { createInstallationTokens } from './installation-tokens.ts';

const rpcIdSchema = z.union([z.string(), z.number()]);
const toolCallSchema = z.object({
    id: rpcIdSchema,
    method: z.literal('tools/call'),
    params: z.object({
        arguments: z.object({ owner: z.string().min(1).optional() }).optional(),
        name: z.string().min(1),
    }),
});

const ownerlessRead = /^(?:get|list|search)_/u;

type McpFetch = (url: string | URL, init?: RequestInit) => Promise<Response>;

export type GithubInstallationLookup = (
    connectionId: string,
    owner: string
) => Promise<number | null>;

export interface GithubBot {
    fetch(connectionId: string, next: McpFetch): McpFetch;
}

export function createGithubBot(
    app: GithubApp,
    findInstallation: GithubInstallationLookup,
    now: () => number = Date.now
) {
    const tokens = createInstallationTokens(app, now);
    return {
        fetch: (connectionId, next) => async (url, init) => {
            const call = readToolCall(init?.body);
            if (call === null) {
                return await next(url, init);
            }
            if (call.kind === 'unreadable') {
                return refusal(call.id, 'Haus could not read this GitHub tool call.');
            }
            const { owner } = call;
            if (owner === undefined) {
                return ownerlessRead.test(call.name)
                    ? await next(url, init)
                    : refusal(
                          call.id,
                          `${call.name} names no owner, so it would act as the person who signed in to GitHub. Agents act on GitHub only as the Haus GitHub App: name the repository owner.`
                      );
            }
            const installationId = await findInstallation(connectionId, owner);
            if (installationId === null) {
                return refusal(
                    call.id,
                    `The Haus GitHub App is not installed on ${owner}, so Agents cannot act there. Ask an Owner or Admin to install it on ${owner}.`
                );
            }
            const send = async () => {
                const headers = new Headers(init?.headers);
                headers.set('Authorization', `Bearer ${await tokens.read(installationId)}`);
                return await next(url, { ...init, headers });
            };
            const response = await send();
            if (response.status !== 401) {
                return response;
            }
            tokens.forget(installationId);
            return await send();
        },
    } satisfies GithubBot;
}

export function githubInstallationLookup(db: HausDatabase) {
    return (async (connectionId, owner) => {
        const [row] = await db
            .select({ installationId: githubInstallationsTable.installationId })
            .from(githubInstallationsTable)
            .where(
                and(
                    eq(githubInstallationsTable.connectionId, connectionId),
                    ne(githubInstallationsTable.status, 'removed'),
                    eq(sql`lower(${githubInstallationsTable.accountLogin})`, owner.toLowerCase())
                )
            )
            .limit(1);
        return row?.installationId ?? null;
    }) satisfies GithubInstallationLookup;
}

function readToolCall(body: RequestInit['body']) {
    const message = typeof body === 'string' ? parseJson(body) : null;
    if (!(isRecord(message) && message.method === 'tools/call')) {
        return null;
    }
    const parsed = toolCallSchema.safeParse(message);
    if (!parsed.success) {
        const id = rpcIdSchema.safeParse(message.id);
        return { id: id.success ? id.data : null, kind: 'unreadable' as const };
    }
    return {
        id: parsed.data.id,
        kind: 'call' as const,
        name: parsed.data.params.name,
        owner: parsed.data.params.arguments?.owner,
    };
}

function parseJson(text: string) {
    try {
        return JSON.parse(text) as unknown;
    } catch {
        return null;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function refusal(id: number | string | null, text: string) {
    return Response.json({
        id,
        jsonrpc: '2.0',
        result: { content: [{ text, type: 'text' }], isError: true },
    });
}
