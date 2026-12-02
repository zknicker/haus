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

export type GithubInstallationIssue = 'permissions' | 'removed' | 'suspended';

export function githubInstallationIssue(
    installation: Pick<GithubInstallation, 'permissions' | 'status'>
) {
    if (installation.status === 'removed') {
        return 'removed' satisfies GithubInstallationIssue;
    }
    if (installation.status === 'suspended') {
        return 'suspended' satisfies GithubInstallationIssue;
    }
    const missing = triggerPermissions.some((permission) => !installation.permissions[permission]);
    return missing ? ('permissions' satisfies GithubInstallationIssue) : null;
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

export function githubUnlinkBody(dependents: readonly Trigger[]) {
    const reach =
        'Haus stops reaching its repositories. The Haus GitHub App stays installed on GitHub.';
    if (dependents.length === 0) {
        return reach;
    }
    const names = dependents.map((trigger) => trigger.title).join(', ');
    const verb = dependents.length === 1 ? 'stops' : 'stop';
    return `${reach} ${names} ${verb} firing.`;
}

export interface GithubSetupNotice {
    status: 'accent' | 'danger' | 'success';
    title: string;
}

const refusalTitles: Record<string, string> = {
    github_admin_required: 'Only a Server Owner or Admin can add an organization.',
    github_installation_already_bound: 'That organization is linked to another Haus Server.',
    github_installation_not_found: 'GitHub didn’t report the install. Try again.',
    github_owner_required: 'Only an owner of that GitHub account can add it.',
    github_sign_in_required: 'Sign in to GitHub again, then add the organization.',
    github_unavailable: 'GitHub didn’t answer. Try again.',
};

export function githubSetupNotice(outcome: string) {
    if (outcome === 'bound') {
        return { status: 'success', title: 'Organization added.' } satisfies GithubSetupNotice;
    }
    if (outcome === 'requested') {
        return {
            status: 'accent',
            title: 'GitHub asked an owner of that account to install the Haus App.',
        } satisfies GithubSetupNotice;
    }
    return {
        status: 'danger',
        title: refusalTitles[outcome] ?? 'The organization wasn’t added. Try again.',
    } satisfies GithubSetupNotice;
}
