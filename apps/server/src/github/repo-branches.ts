import type { RepoBranches } from '@haus/api';
import { and, asc, eq, sql } from 'drizzle-orm';
import * as z from 'zod';
import type { HausDatabase } from '../postgres/connection.ts';
import { githubInstallationsTable, reposTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { GithubApiError, githubNextPage, githubRequest } from './github-api.ts';
import type { GithubApp } from './github-app.ts';
import { createScopedInstallationTokens } from './installation-tokens.ts';

const branchLimit = 500;
const unavailable = { status: 'unavailable' } satisfies RepoBranches;

export async function listRepoBranches(
    db: Pick<HausDatabase, 'select'>,
    app: GithubApp | null,
    member: Pick<HausUser, 'id'> | null,
    input: { repository: string; serverId: string }
) {
    await requireServerMembership(db, member, input.serverId);
    const [listed] = await db
        .select({ repository: reposTable.repository })
        .from(reposTable)
        .where(
            and(
                eq(reposTable.serverId, input.serverId),
                eq(reposTable.repository, input.repository)
            )
        )
        .limit(1);
    if (!(app && listed)) {
        return unavailable;
    }
    const [owner = '', name = ''] = input.repository.split('/');
    const installationId = await readActiveInstallation(db, input.serverId, owner);
    if (installationId === null) {
        return unavailable;
    }
    try {
        const token = await scopedTokensOf(app).read(installationId, {
            permissions: { contents: 'read' },
            repositories: [name],
        });
        return await readBranches(app, token.token, input.repository);
    } catch (cause) {
        if (cause instanceof GithubApiError) {
            return unavailable;
        }
        throw cause;
    }
}

async function readBranches(app: GithubApp, token: string, repository: string) {
    const credential = { kind: 'installation', token } as const;
    const repo = await githubRequest({ credential, path: `/repos/${repository}` }, app.transport);
    const defaultBranch = repoSchema.parse(repo.body).default_branch;
    const names: string[] = [];
    let path: string | null = `/repos/${repository}/branches`;
    let query: Record<string, number> | undefined = { per_page: 100 };
    while (path && names.length < branchLimit) {
        const response = await githubRequest({ credential, path, query }, app.transport);
        names.push(...branchesSchema.parse(response.body).map((branch) => branch.name));
        path = githubNextPage(response.headers);
        query = undefined;
    }
    const others = names.filter((branch) => branch !== defaultBranch);
    return {
        branches: others.slice(0, branchLimit),
        defaultBranch,
        status: 'ready',
        truncated: path !== null || others.length > branchLimit,
    } satisfies RepoBranches;
}

async function readActiveInstallation(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    owner: string
) {
    const [installation] = await db
        .select({ installationId: githubInstallationsTable.installationId })
        .from(githubInstallationsTable)
        .where(
            and(
                eq(githubInstallationsTable.serverId, serverId),
                eq(githubInstallationsTable.status, 'active'),
                eq(sql`lower(${githubInstallationsTable.accountLogin})`, owner)
            )
        )
        .orderBy(asc(githubInstallationsTable.createdAt))
        .limit(1);
    return installation?.installationId ?? null;
}

const repoSchema = z.object({ default_branch: z.string().min(1).max(255) });
const branchesSchema = z.array(z.object({ name: z.string().min(1).max(255) }));

type ScopedTokens = ReturnType<typeof createScopedInstallationTokens>;
const scopedTokens = new WeakMap<GithubApp, ScopedTokens>();

function scopedTokensOf(app: GithubApp) {
    const held = scopedTokens.get(app);
    if (held) {
        return held;
    }
    const created = createScopedInstallationTokens(app);
    scopedTokens.set(app, created);
    return created;
}
