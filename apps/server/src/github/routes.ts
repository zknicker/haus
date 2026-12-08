import type { FastifyInstance } from 'fastify';
import type { GithubDelivery, GithubIngestOutcome } from './delivery-ingest.ts';
import type { GithubApp } from './github-app.ts';
import { registerGithubSinkRoute } from './sink-route.ts';
import { registerGithubWebhookRoute } from './webhook-route.ts';

export const githubRoutePaths = {
    sink: '/api/github/sink',
    webhook: '/api/github/webhook',
} as const;

export interface GithubRouteOptions {
    githubApp: GithubApp | null;
    ingest(delivery: GithubDelivery): Promise<GithubIngestOutcome>;
}

export async function registerGithubRoutes(app: FastifyInstance, options: GithubRouteOptions) {
    await registerGithubSinkRoute(app, githubRoutePaths.sink);
    await registerGithubWebhookRoute(app, {
        ingest: options.ingest,
        path: githubRoutePaths.webhook,
        webhookSecret: options.githubApp?.config.webhookSecret ?? null,
    });
}
