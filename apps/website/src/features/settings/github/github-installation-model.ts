import {
    type GithubInstallation,
    type GithubInstallCandidate,
    githubTriggerEventPermission,
    type Trigger,
} from '@haus/api';

export function githubRepositoryScopeLabel(
    installation: Pick<GithubInstallation, 'accessibleRepositoryCount' | 'repositorySelection'>
) {
    if (installation.repositorySelection === 'all') {
        return 'All repositories';
    }
    const count = installation.accessibleRepositoryCount;
    return count === 1 ? '1 repository' : `${count} repositories`;
}

export function githubCandidateDescription(candidate: GithubInstallCandidate) {
    return candidate.repositorySelection === 'all' ? 'All repositories' : 'Selected repositories';
}

const triggerPermissions = [...new Set(Object.values(githubTriggerEventPermission))];

export function githubInstallationStatus(
    installation: Pick<GithubInstallation, 'permissions' | 'status'>
) {
    if (installation.status === 'removed') {
        return 'Removed';
    }
    if (installation.status === 'suspended') {
        return 'Suspended';
    }
    const missing = triggerPermissions.some((permission) => !installation.permissions[permission]);
    return missing ? 'Permissions update needed' : null;
}

export function githubInstallationDescription(
    installation: Pick<
        GithubInstallation,
        'accessibleRepositoryCount' | 'permissions' | 'repositorySelection' | 'status'
    >
) {
    const scope = githubRepositoryScopeLabel(installation);
    const status = githubInstallationStatus(installation);
    return status ? `${status} · ${scope}` : scope;
}

export function githubInstallationSettingsUrl(
    installation: Pick<GithubInstallation, 'account' | 'githubInstallationId'>
) {
    const id = installation.githubInstallationId;
    return installation.account.type === 'Organization'
        ? `https://github.com/organizations/${encodeURIComponent(installation.account.login)}/settings/installations/${id}`
        : `https://github.com/settings/installations/${id}`;
}

export function triggersOnInstallation(triggers: readonly Trigger[], installationId: string) {
    return triggers.filter(
        (trigger) => trigger.kind === 'github' && trigger.github.installationId === installationId
    );
}

export function githubRemovalBody(login: string, dependents: readonly Trigger[]) {
    const stays = `The Haus App stays installed on ${login} until an owner uninstalls it on GitHub.`;
    if (dependents.length === 0) {
        return `No Triggers use this installation. ${stays}`;
    }
    const names = dependents.map((trigger) => trigger.title).join(', ');
    const verb = dependents.length === 1 ? 'stops' : 'stop';
    return `${names} ${verb} firing, and ${dependents.length === 1 ? 'its Captain is' : 'their Captains are'} told why. ${stays}`;
}

export interface GithubSetupNotice {
    description: string;
    status: 'accent' | 'danger' | 'success';
    title: string;
}

const refusalNotices: Record<string, Omit<GithubSetupNotice, 'status'>> = {
    github_admin_required: {
        description: 'Only a Server Owner or Admin can add a GitHub installation.',
        title: 'Not added',
    },
    github_installation_already_bound: {
        description: 'That installation already belongs to another Haus Server or connection.',
        title: 'Already in use',
    },
    github_installation_not_found: {
        description: 'GitHub did not report the installation. Try Install on GitHub again.',
        title: 'Installation not found',
    },
    github_owner_required: {
        description:
            'Only an owner of the GitHub account can add its installation. Ask an owner to sign in and add it.',
        title: 'Owner required',
    },
    github_sign_in_required: {
        description: 'Sign in to GitHub again, then add the installation.',
        title: 'Sign in required',
    },
    github_unavailable: {
        description: 'GitHub did not answer. Use Add existing installation to try again.',
        title: 'GitHub unavailable',
    },
};

export function githubSetupNotice(outcome: string) {
    if (outcome === 'bound') {
        return {
            description: 'Haus can clone and push to the repositories it reaches now.',
            status: 'success',
            title: 'Installation added',
        } satisfies GithubSetupNotice;
    }
    if (outcome === 'requested') {
        return {
            description:
                'GitHub sent your request to an owner of that account. Once they install the Haus App, add it here.',
            status: 'accent',
            title: 'Install requested',
        } satisfies GithubSetupNotice;
    }
    const notice = refusalNotices[outcome] ?? {
        description: 'The installation was not added. Try Install on GitHub again.',
        title: 'Not added',
    };
    return { ...notice, status: 'danger' } satisfies GithubSetupNotice;
}
