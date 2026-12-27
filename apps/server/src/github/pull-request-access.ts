import type { GithubInstallationPermissions, PullRequestKeyInput } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { liveInstallation } from './computer-git-credential.ts';
import { GithubApiError } from './github-api.ts';
import type { GithubApp } from './github-app.ts';
import { type InstallationTokenScope, scopedTokensOf } from './installation-tokens.ts';

export interface PullRequestSource {
    number: number;
    repository: string;
    token: string;
}

const readable = ['checks', 'contents', 'issues', 'pull_requests', 'statuses'];

export function openPullRequestRead(db: HausDatabase, app: GithubApp, key: PullRequestKeyInput) {
    return openAccess(db, app, key, (granted) => ({
        ...Object.fromEntries(
            readable.filter((name) => granted[name]).map((name) => [name, 'read' as const])
        ),
        metadata: 'read',
    }));
}

export function openPullRequestMerge(db: HausDatabase, app: GithubApp, key: PullRequestKeyInput) {
    return openAccess(db, app, key, (granted) => ({
        contents: 'write',
        ...(granted.workflows === 'write' ? { workflows: 'write' } : {}),
    }));
}

async function openAccess(
    db: HausDatabase,
    app: GithubApp,
    key: PullRequestKeyInput,
    permissionsOf: (
        granted: GithubInstallationPermissions
    ) => NonNullable<InstallationTokenScope['permissions']>
) {
    const [owner = '', name = ''] = key.repository.split('/');
    const installation = await liveInstallation(db, key.serverId, owner);
    if (!installation) {
        return null;
    }
    const { installationId, permissions } = installation;
    const scope = { permissions: permissionsOf(permissions), repositories: [name] };
    const tokens = scopedTokensOf(app);
    const minted = await unlessHidden(tokens.read(installationId, scope));
    if (!minted) {
        return null;
    }
    const source: PullRequestSource = {
        number: key.number,
        repository: key.repository,
        token: minted.token,
    };
    return {
        canMerge: permissions.contents === 'write',
        forget: () => tokens.forget(installationId, scope),
        source,
        transport: app.transport,
    };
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
