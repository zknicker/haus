import { and, eq, ne, sql } from 'drizzle-orm';
import * as z from 'zod';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubInstallationsTable } from '../postgres/schema.ts';
import { isRepoOnServer } from '../repos/repo-folder-read.ts';
import type { GithubApp } from './github-app.ts';
import { createInstallationTokens, createScopedInstallationTokens } from './installation-tokens.ts';

const rpcIdSchema = z.union([z.string(), z.number()]);
const toolCallSchema = z.object({
    id: rpcIdSchema,
    method: z.literal('tools/call'),
    params: z.object({
        arguments: z
            .object({
                owner: z.string().min(1).optional(),
                repo: z.string().min(1).optional(),
            })
            .optional(),
        name: z.string().min(1),
    }),
});

const ownerlessRead = /^(?:get|list|search)_/u;
const ownedRead = /^(?:get|list|search)_|_(?:get|list|read)$/u;
const writesWithoutRepo = new Set(['projects_write']);

type McpFetch = (url: string | URL, init?: RequestInit) => Promise<Response>;

export type GithubAccessLookup = (
    connectionId: string,
    target: { owner: string; repo: string | undefined }
) => Promise<{ installationId: number; listed: boolean } | null>;

export interface GithubBot {
    fetch(connectionId: string, next: McpFetch): McpFetch;
}

export function createGithubBot(
    app: GithubApp,
    findAccess: GithubAccessLookup,
    now: () => number = Date.now
) {
    const tokens = createInstallationTokens(app, now);
    const repoTokens = createScopedInstallationTokens(app, now);
    return {
        fetch: (connectionId, next) => async (url, init) => {
            const call = readToolCall(init?.body);
            if (call === null) {
                return await next(url, init);
            }
            if (call.kind === 'unreadable') {
                return refusal(call.id, 'Haus could not read this GitHub tool call.');
            }
            const { name, owner, repo } = call;
            if (owner === undefined) {
                return ownerlessRead.test(call.name)
                    ? await next(url, init)
                    : refusal(
                          call.id,
                          `${call.name} names no owner, so it would act as the person who signed in to GitHub. Agents act on GitHub only as the Haus GitHub App: name the repository owner.`
                      );
            }
            const access = await findAccess(connectionId, { owner, repo });
            if (access === null) {
                return refusal(
                    call.id,
                    `The Haus GitHub App is not installed on ${owner}, so Agents cannot act there. Ask an Owner or Admin to install it on ${owner}.`
                );
            }
            const { installationId, listed } = access;
            const writes = !ownedRead.test(name);
            if (writes && repo === undefined && !writesWithoutRepo.has(name)) {
                return refusal(
                    call.id,
                    `${name} names no repo, so Haus cannot tell whether it stays within this Server's repos. Name the repo.`
                );
            }
            if (writes && repo !== undefined && !listed) {
                return refusal(
                    call.id,
                    `${owner}/${repo} is not one of this Server's repos, so Agents can read it on GitHub but not change it. An Owner or Admin adds it under Haus → GitHub.`
                );
            }
            const scope = writes && repo !== undefined ? { repositories: [repo] } : null;
            const send = async () => {
                const token = scope
                    ? (await repoTokens.read(installationId, scope)).token
                    : await tokens.read(installationId);
                const headers = new Headers(init?.headers);
                headers.set('Authorization', `Bearer ${token}`);
                return await next(url, { ...init, headers });
            };
            const response = await send();
            if (response.status !== 401) {
                return response;
            }
            if (scope) {
                repoTokens.forget(installationId, scope);
            } else {
                tokens.forget(installationId);
            }
            return await send();
        },
    } satisfies GithubBot;
}

export function githubAccessLookup(db: HausDatabase) {
    return (async (connectionId, { owner, repo }) => {
        const [row] = await db
            .select({
                installationId: githubInstallationsTable.installationId,
                serverId: githubInstallationsTable.serverId,
            })
            .from(githubInstallationsTable)
            .where(
                and(
                    eq(githubInstallationsTable.connectionId, connectionId),
                    ne(githubInstallationsTable.status, 'removed'),
                    eq(sql`lower(${githubInstallationsTable.accountLogin})`, owner.toLowerCase())
                )
            )
            .limit(1);
        if (!row) {
            return null;
        }
        return {
            installationId: row.installationId,
            listed:
                repo !== undefined &&
                (await isRepoOnServer(db, {
                    repository: `${owner}/${repo}`,
                    serverId: row.serverId,
                })),
        };
    }) satisfies GithubAccessLookup;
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
        repo: parsed.data.params.arguments?.repo,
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
