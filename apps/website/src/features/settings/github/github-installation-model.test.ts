import { expect, test } from 'bun:test';
import type { Trigger } from '@haus/api';
import {
    githubInstallationIssue,
    githubInstallationSettingsUrl,
    githubRepositoryScopeLabel,
    githubSetupNotice,
    githubUnlinkBody,
} from './github-installation-model.ts';

const fullPermissions = {
    actions: 'write',
    checks: 'read',
    contents: 'write',
    deployments: 'read',
    issues: 'write',
    pull_requests: 'write',
} as const;

test('an installation states its repository reach once', () => {
    expect(
        githubRepositoryScopeLabel({ accessibleRepositoryCount: 9, repositorySelection: 'all' })
    ).toBe('All repositories');
    expect(
        githubRepositoryScopeLabel({
            accessibleRepositoryCount: 1,
            repositorySelection: 'selected',
        })
    ).toBe('1 repository');
    expect(
        githubRepositoryScopeLabel({
            accessibleRepositoryCount: 4,
            repositorySelection: 'selected',
        })
    ).toBe('4 repositories');
});

test('a healthy installation has no issue; problems name themselves', () => {
    expect(githubInstallationIssue({ permissions: fullPermissions, status: 'active' })).toBeNull();
    expect(githubInstallationIssue({ permissions: fullPermissions, status: 'suspended' })).toBe(
        'suspended'
    );
    expect(githubInstallationIssue({ permissions: {}, status: 'removed' })).toBe('removed');
    const { checks: _checks, ...withoutChecks } = fullPermissions;
    expect(githubInstallationIssue({ permissions: withoutChecks, status: 'active' })).toBe(
        'permissions'
    );
});

test('Manage access on GitHub opens the org or user installation settings', () => {
    expect(
        githubInstallationSettingsUrl({
            account: { id: 1, login: 'acme', type: 'Organization' },
            githubInstallationId: 42,
        })
    ).toBe('https://github.com/organizations/acme/settings/installations/42');
    expect(
        githubInstallationSettingsUrl({
            account: { id: 2, login: 'zach', type: 'User' },
            githubInstallationId: 7,
        })
    ).toBe('https://github.com/settings/installations/7');
});

test('unlinking names every dependent Trigger', () => {
    const trigger = { title: 'CI failed' } as Trigger;
    expect(githubUnlinkBody([trigger])).toEndWith('CI failed stops firing.');
    expect(githubUnlinkBody([])).toBe(
        'Haus stops reaching its repositories. The Haus GitHub App stays installed on GitHub.'
    );
});

test('the setup outcome is one line: success, request, or a named refusal', () => {
    expect(githubSetupNotice('bound')).toEqual({
        status: 'success',
        title: 'Organization added.',
    });
    expect(githubSetupNotice('requested').status).toBe('accent');
    expect(githubSetupNotice('github_owner_required')).toEqual({
        status: 'danger',
        title: 'Only an owner of that GitHub account can add it.',
    });
    expect(githubSetupNotice('something_new').status).toBe('danger');
});
