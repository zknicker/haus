import { type GithubTriggerView, githubTriggerEventsSchema } from '@haus/api';
import type { githubTriggerConfigsTable } from '../postgres/schema.ts';

export interface GithubTriggerRow {
    config: typeof githubTriggerConfigsTable.$inferSelect;
    installationLogin: string;
}

export function toGithubTriggerView(row: GithubTriggerRow) {
    const { config } = row;
    return {
        events: githubTriggerEventsSchema.parse(config.events),
        installationId: config.installationRowId,
        installationLogin: row.installationLogin,
        problem: config.problem,
        problemSince: config.problemSince?.toISOString() ?? null,
        repositories:
            config.repositoryScope === 'installation'
                ? { scope: 'installation' }
                : { names: config.repositoryNames, scope: 'repositories' },
        suppressedCount: config.suppressedCount,
    } satisfies GithubTriggerView;
}
