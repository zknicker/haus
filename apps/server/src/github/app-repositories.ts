import type { GithubRepository } from '@haus/api';
import * as z from 'zod';
import { GithubApiError, githubNextPage, githubRequest } from './github-api.ts';
import type { GithubApp } from './github-app.ts';
import { createInstallationTokens } from './installation-tokens.ts';

const repositorySchema = z.object({
    full_name: z.string().min(1),
    id: z.number().int().positive(),
    private: z.boolean(),
});

export async function readAppInstallationRepositories(app: GithubApp, installationId: number) {
    const token = await tokensOf(app).read(installationId);
    const repositories: GithubRepository[] = [];
    let path: string | null = '/installation/repositories';
    let query: Record<string, number> | undefined = { per_page: 100 };
    while (path) {
        const response = await githubRequest(
            { credential: { kind: 'installation', token }, path, query },
            app.transport
        );
        const page = z
            .object({ repositories: z.array(repositorySchema) })
            .parse(response.body).repositories;
        repositories.push(
            ...page.map((repository) => ({
                fullName: repository.full_name,
                id: repository.id,
                private: repository.private,
            }))
        );
        path = githubNextPage(response.headers);
        query = undefined;
    }
    return repositories;
}

export async function readAppRepositoryReach(
    app: GithubApp,
    installationId: number,
    repository: string
) {
    try {
        const token = await tokensOf(app).read(installationId);
        await githubRequest(
            { credential: { kind: 'installation', token }, path: `/repos/${repository}` },
            app.transport
        );
        return 'reachable' as const;
    } catch (cause) {
        if (cause instanceof GithubApiError) {
            return cause.failure === 'retryable'
                ? ('unavailable' as const)
                : ('unreachable' as const);
        }
        throw cause;
    }
}

type InstallationTokens = ReturnType<typeof createInstallationTokens>;
const tokens = new WeakMap<GithubApp, InstallationTokens>();

export function tokensOf(app: GithubApp) {
    const held = tokens.get(app);
    if (held) {
        return held;
    }
    const created = createInstallationTokens(app);
    tokens.set(app, created);
    return created;
}
