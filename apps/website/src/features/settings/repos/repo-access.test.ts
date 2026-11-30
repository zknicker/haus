import { expect, test } from 'bun:test';
import { repoAccessFix, repoFolderSummary } from './repo-access.ts';

const acme = {
    account: { id: 77, login: 'Acme', type: 'Organization' },
    githubInstallationId: 5201,
} as const;
const github = {
    connectionId: 'mcp_github',
    hasLiveInstallation: true,
    status: 'connected',
} as const;
const admin = { canManage: true, github };
const member = { canManage: false, github };

test('an installed owner is fixed in its installation settings on GitHub', () => {
    expect(repoAccessFix({ installation: acme, status: 'app-needs-access' }, member)).toEqual({
        kind: 'settings',
        url: 'https://github.com/organizations/Acme/settings/installations/5201',
    });
});

test('an owner with no installation is installed by an Owner or Admin, or asked for on the connection', () => {
    const access = { installation: null, status: 'app-needs-access' } as const;

    expect(repoAccessFix(access, admin)).toEqual({ connectionId: 'mcp_github', kind: 'install' });
    expect(repoAccessFix(access, member)).toEqual({
        connectionId: 'mcp_github',
        kind: 'connection',
    });
});

test('no GitHub connection sends people to Connections; ready and unavailable have nothing to fix', () => {
    expect(repoAccessFix({ status: 'github-not-connected' }, admin)).toEqual({ kind: 'connect' });
    expect(repoAccessFix({ status: 'ready' }, admin)).toBeNull();
    expect(repoAccessFix({ status: 'github-unavailable' }, admin)).toBeNull();
});

test('a repo names the Devices that hold it, and a folder that is not there', () => {
    expect(repoFolderSummary({ devices: [] })).toBe('No folders yet');
    expect(
        repoFolderSummary({
            devices: [
                {
                    computerId: 'cmp_1',
                    computerName: 'MacBook Pro',
                    kind: 'linked',
                    path: '/a',
                    state: 'present',
                },
                {
                    computerId: 'cmp_2',
                    computerName: 'Mac mini',
                    kind: 'haus-clone',
                    path: '/b',
                    state: 'missing',
                },
                {
                    computerId: 'cmp_3',
                    computerName: null,
                    kind: 'linked',
                    path: '/c',
                    state: null,
                },
            ],
        })
    ).toBe('MacBook Pro, Mac mini (missing), Unnamed device');
});
