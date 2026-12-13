import {
    type GithubInstallation,
    type GithubTriggerConfigInput,
    type GithubTriggerProblem,
    type GithubTriggerView,
    githubTriggerEventsMax,
    githubTriggerRepositoriesMax,
    type McpConnection,
} from '@haus/api';
import { type GithubEventDraft, githubEventFromDraft } from './trigger-github-events-model.ts';

export interface GithubTriggerDraft {
    events: GithubEventDraft[];
    installationId: string | null;
    repositories: string[];
    scope: 'installation' | 'repositories';
}

export type GithubInstallationBlocker =
    | 'project_access_required'
    | 'connect_github'
    | 'sign_in_required';

type GithubConnectionAccess = Pick<McpConnection, 'connected' | 'id'> & {
    grants: readonly Pick<McpConnection['grants'][number], 'projectId'>[];
};

export interface GithubInstallationOption {
    blocker: GithubInstallationBlocker | null;
    installation: GithubInstallation;
}

const githubAccessFreshForMs = 24 * 60 * 60 * 1000;

export function githubInstallationOptions(
    data: {
        connections: readonly GithubConnectionAccess[];
        installations: readonly GithubInstallation[];
    },
    context: { now: number; projectId: string | null }
) {
    return data.installations
        .filter((installation) => installation.status === 'active')
        .map((installation) => ({
            blocker: installationBlocker(installation, data.connections, context),
            installation,
        }));
}

export function createGithubTriggerDraft(options: readonly GithubInstallationOption[]) {
    const usable = options.filter((option) => option.blocker === null);
    return {
        events: [],
        installationId: usable.length === 1 ? (usable[0]?.installation.id ?? null) : null,
        repositories: [],
        scope: 'installation',
    } satisfies GithubTriggerDraft;
}

export function githubInstallationRemedy(blocker: GithubInstallationBlocker, agentName: string) {
    switch (blocker) {
        case 'connect_github':
            return 'Connect GitHub in Settings → Connections';
        case 'sign_in_required':
            return 'Sign in to GitHub again in Settings → Connections';
        case 'project_access_required':
            return `Add GitHub to ${agentName}’s Project in its Project settings → Connections`;
        default:
            return blocker satisfies never;
    }
}

export function githubConfigFromDraft(draft: GithubTriggerDraft) {
    if (!draft.installationId) {
        return null;
    }
    if (
        draft.scope === 'repositories' &&
        (draft.repositories.length === 0 ||
            draft.repositories.length > githubTriggerRepositoriesMax)
    ) {
        return null;
    }
    if (draft.events.length === 0 || draft.events.length > githubTriggerEventsMax) {
        return null;
    }
    const events = draft.events.map(githubEventFromDraft);
    if (events.some((entry) => entry === null)) {
        return null;
    }
    return {
        events: events.flatMap((entry) => (entry ? [entry] : [])),
        installationId: draft.installationId,
        repositories:
            draft.scope === 'installation'
                ? { scope: 'installation' }
                : { names: draft.repositories, scope: 'repositories' },
    } satisfies GithubTriggerConfigInput | null;
}

export function githubScopeSummary(view: Pick<GithubTriggerView, 'repositories'>) {
    return view.repositories.scope === 'installation'
        ? 'All accessible repositories'
        : view.repositories.names.join(', ');
}

const problemTitles: Record<GithubTriggerProblem, string> = {
    agent_access_revoked: 'Project access removed',
    installation_removed: 'Installation removed',
    installation_suspended: 'Installation suspended',
    permissions_missing: 'Permissions missing',
    repositories_unavailable: 'Repositories unavailable',
    sign_in_required: 'Sign in required',
};

export function githubProblemTitle(problem: GithubTriggerProblem) {
    return problemTitles[problem];
}

export function githubProblemFix(
    problem: GithubTriggerProblem,
    context: { agentName: string; login: string }
) {
    switch (problem) {
        case 'installation_removed':
            return `The Haus App installation on ${context.login} was removed from Haus. Install it again from Settings → Connections → GitHub, then recreate this trigger.`;
        case 'installation_suspended':
            return `The Haus App is suspended on ${context.login}. An owner of that account must unsuspend it on GitHub.`;
        case 'repositories_unavailable':
            return 'A selected repository is no longer reachable through the installation. Add it back to the installation on GitHub.';
        case 'permissions_missing':
            return `The installation on ${context.login} has not accepted a permission these events need. An owner must accept the Haus App’s permission update on GitHub.`;
        case 'agent_access_revoked':
            return `${context.agentName}’s Project no longer has the GitHub connection. Add it back in Project settings → Connections.`;
        case 'sign_in_required':
            return 'GitHub needs a fresh sign-in. Sign in again from Settings → Connections → GitHub.';
        default:
            return problem satisfies never;
    }
}

function installationBlocker(
    installation: GithubInstallation,
    connections: readonly GithubConnectionAccess[],
    context: { now: number; projectId: string | null }
) {
    const connection = connections.find((candidate) => candidate.id === installation.connectionId);
    if (!connection?.connected) {
        return 'connect_github' as const;
    }
    const synced = installation.accessSyncedAt ? Date.parse(installation.accessSyncedAt) : null;
    if (synced === null || context.now - synced > githubAccessFreshForMs) {
        return 'sign_in_required' as const;
    }
    const blocker: GithubInstallationBlocker | null = connection.grants.some(
        (grant) => grant.projectId === context.projectId
    )
        ? null
        : 'project_access_required';
    return blocker;
}
