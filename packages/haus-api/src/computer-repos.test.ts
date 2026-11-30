import { expect, test } from 'bun:test';
import {
    computerCliRepoAddInputSchema,
    computerCliRepoFolderInputSchema,
    computerLinkRepoFoldersInputSchema,
    computerReposSchema,
    computerRepoScanSchema,
    computerSetReposFolderInputSchema,
    repoLinkOutcomeSchema,
    reposFolderSchema,
} from './computer-repos.ts';

const device = { computerId: 'cmp_1', serverId: 'srv_1' };

test('a Repos folder is the default, whose path may be unreported, or a chosen path', () => {
    expect(reposFolderSchema.parse({ kind: 'default', path: null })).toEqual({
        kind: 'default',
        path: null,
    });
    expect(reposFolderSchema.parse({ kind: 'chosen', path: '/Volumes/code' }).kind).toBe('chosen');
    expect(reposFolderSchema.safeParse({ kind: 'chosen', path: null }).success).toBe(false);
    expect(reposFolderSchema.safeParse({ kind: 'chosen', path: 'code' }).success).toBe(false);
});

test("a Device's repos carry its Repos folder and folders of both kinds", () => {
    const repos = computerReposSchema.parse({
        canEdit: false,
        canRemove: true,
        folders: [
            {
                addedAt: '2026-11-30T12:00:00.000Z',
                computerId: 'cmp_1',
                kind: 'haus-clone',
                path: '/Users/ada/.haus/computer/servers/srv_1/repos/acme/widgets',
                repository: 'acme/widgets',
            },
        ],
        reposFolder: { kind: 'default', path: '/Users/ada/.haus/computer/servers/srv_1/repos' },
    });
    expect(repos.folders[0]?.kind).toBe('haus-clone');
    expect(computerReposSchema.safeParse({ ...repos, canAdd: true }).success).toBe(false);
});

test('setting the Repos folder takes an absolute path or null for the default', () => {
    expect(computerSetReposFolderInputSchema.parse({ ...device, path: null }).path).toBeNull();
    expect(computerSetReposFolderInputSchema.safeParse({ ...device, path: '~/code' }).success).toBe(
        false
    );
});

test("a scan marks each checkout's Server and Device standing", () => {
    const scan = computerRepoScanSchema.parse({
        checkouts: [
            {
                deviceFolder: null,
                onServer: false,
                path: '/Users/ada/src/gears',
                repository: 'Acme/Gears',
            },
            {
                deviceFolder: { kind: 'linked', path: '/Users/ada/src/widgets' },
                onServer: true,
                path: '/Users/ada/src/widgets',
                repository: 'acme/widgets',
            },
        ],
        path: '/Users/ada/src',
    });
    expect(scan.checkouts.map((checkout) => checkout.repository)).toEqual([
        'acme/gears',
        'acme/widgets',
    ]);
});

test('linking takes one to a hundred paths and answers an outcome per path', () => {
    expect(computerLinkRepoFoldersInputSchema.safeParse({ ...device, paths: [] }).success).toBe(
        false
    );
    expect(
        repoLinkOutcomeSchema.parse({
            addedToServer: true,
            path: '/Users/ada/src/gears',
            repository: 'acme/gears',
            status: 'linked',
        }).status
    ).toBe('linked');
    expect(
        repoLinkOutcomeSchema.parse({
            message: 'acme/gears is not on this Server. Ask an Owner or Admin to add it.',
            path: '/Users/ada/src/gears',
            reason: 'not-on-server',
            status: 'refused',
        }).status
    ).toBe('refused');
    expect(
        repoLinkOutcomeSchema.safeParse({
            path: '/Users/ada/src/gears',
            reason: 'offline',
            status: 'refused',
        }).success
    ).toBe(false);
});

test('the CLI sends what it read on the machine, strictly', () => {
    const scope = { accessToken: 'hcl_token', computerId: 'cmp_1' };
    expect(
        computerCliRepoAddInputSchema.parse({
            ...scope,
            path: '/Users/ada/src/widgets',
            repository: 'Acme/Widgets',
        }).repository
    ).toBe('acme/widgets');
    expect(computerCliRepoFolderInputSchema.parse({ ...scope, path: null }).path).toBeNull();
    expect(
        computerCliRepoFolderInputSchema.safeParse({ ...scope, extra: 1, path: null }).success
    ).toBe(false);
});
