import type { PullRequestKeyInput } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { tokensOf } from './app-repositories.ts';
import { GithubApiError } from './github-api.ts';
import type { GithubApp } from './github-app.ts';
import { findPullRequestInstallation } from './pull-request-refresh.ts';

export interface PullRequestSource {
    number: number;
    repository: string;
    token: string;
}

export async function openPullRequestAccess(
    db: HausDatabase,
    app: GithubApp,
    key: PullRequestKeyInput
) {
    const installationId = await findPullRequestInstallation(db, key);
    if (installationId === null) {
        return null;
    }
    const tokens = tokensOf(app);
    const token = await unlessHidden(tokens.read(installationId));
    if (token === null) {
        return null;
    }
    const source: PullRequestSource = { number: key.number, repository: key.repository, token };
    return { forget: () => tokens.forget(installationId), source, transport: app.transport };
}

export async function unlessHidden<T>(read: Promise<T>) {
    try {
        return await read;
    } catch (cause) {
        if (
            cause instanceof GithubApiError &&
            cause.failure !== 'retryable' &&
            cause.status !== null
        ) {
            return null;
        }
        throw cause;
    }
}
