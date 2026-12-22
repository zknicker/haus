import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { ComputerSecretsOperation, ComputerSecretsStatus, OnePasswordItem } from '@haus/api';
import type { SecretsKeychain } from './keychain.ts';
import { browserVaults } from './login-items.ts';
import { secretsVarlockBin } from './runtime.ts';
import {
    connectSecrets,
    disconnectSecrets,
    readSecretsStatus,
    refreshSecretItems,
    type SecretsHost,
    secretsPaths,
} from './store.ts';

const token = `ops_${'a'.repeat(40)}`;
const vault = { id: 'vaultid0000000000000000001', name: 'Agents' };
const apiKey: OnePasswordItem = {
    field: 'credential',
    id: 'item0000000000000000000001',
    title: 'Dummy API Key',
};
const connect: Extract<ComputerSecretsOperation, { kind: 'connect' }> = {
    account: 'my.1password.com',
    items: [apiKey],
    kind: 'connect',
    use: 'commands',
    secondaryFields: [],
    serviceAccountName: 'Haus Computer Mac mini 2026-10-13',
    token,
    vault,
};
const notConnected: ComputerSecretsStatus = { vaults: [], provider: '1password' };

let dataRoot: string;
let stored: Map<string, string>;
let installs: number;
let locked: boolean;

beforeEach(async () => {
    dataRoot = await mkdtemp(join(tmpdir(), 'haus-secrets-'));
    stored = new Map();
    installs = 0;
    locked = false;
});

afterEach(async () => {
    await rm(dataRoot, { force: true, recursive: true });
});

function host(overrides: Partial<SecretsHost> = {}) {
    const keychain: SecretsKeychain = {
        delete: async (account) => {
            stored.delete(account);
        },
        path: '/tmp/test.keychain-db',
        probe: async (account) => {
            if (locked) {
                return 'locked';
            }
            return stored.has(account) ? 'present' : 'missing';
        },
        read: async (account) => stored.get(account) ?? null,
        write: async (account, value) => {
            stored.set(account, value);
        },
    };
    return {
        dataRoot,
        installRuntime: async (root) => {
            installs += 1;
            await mkdir(join(root, 'node_modules', '.bin'), { recursive: true });
            await writeFile(secretsVarlockBin(root), '#!/bin/sh\n');
        },
        keychain,
        serverId: 'srv_1',
        ...overrides,
    } satisfies SecretsHost;
}

describe('Computer Secrets store', () => {
    test('reports not connected before any connect', async () => {
        expect(await readSecretsStatus(host())).toEqual(notConnected);
    });

    test('connect keeps the token in the keychain only and reports names', async () => {
        const status = await connectSecrets(host(), connect);
        expect(status.vaults[0]).toMatchObject({
            account: 'my.1password.com',
            use: 'commands',
            issue: null,
            items: [{ envName: 'DUMMY_API_KEY', title: 'Dummy API Key' }],
            serviceAccountName: 'Haus Computer Mac mini 2026-10-13',
            vault,
        });
        expect(stored.get('srv_1_' + vault.id)).toBe(token);

        const paths = secretsPaths(dataRoot, 'srv_1');
        for (const file of [paths.state, paths.wrapper, join(paths.schemaDir, '.env.schema')]) {
            expect(await readFile(file, 'utf8')).not.toContain(token);
        }
        expect(await readFile(paths.wrapper, 'utf8')).toContain(secretsVarlockBin(paths.root));
        expect((await stat(paths.wrapper)).mode & 0o777).toBe(0o700);
        expect(JSON.stringify(status)).not.toContain(token);
    });

    test('a Computer that cannot install the runtime stores nothing', async () => {
        const failing = host({
            installRuntime: () => Promise.reject(new Error('Could not install Varlock')),
        });
        await expect(connectSecrets(failing, connect)).rejects.toThrow('install Varlock');
        expect(stored.size).toBe(0);
        expect(await readSecretsStatus(host())).toEqual(notConnected);
    });

    test('flags a missing runtime instead of claiming readiness', async () => {
        await connectSecrets(host(), connect);
        await rm(join(secretsPaths(dataRoot, 'srv_1').root, 'node_modules'), {
            recursive: true,
        });
        expect((await readSecretsStatus(host())).vaults[0]).toMatchObject({
            use: 'commands',
            issue: 'runtime-missing',
        });
    });

    test('a missing token requires a new connection', async () => {
        await connectSecrets(host(), connect);
        stored.clear();
        expect((await readSecretsStatus(host())).vaults[0]?.issue).toBe('token-missing');
    });

    test('flags a locked Keychain until it unlocks again', async () => {
        await connectSecrets(host(), connect);
        locked = true;
        expect((await readSecretsStatus(host())).vaults[0]).toMatchObject({
            use: 'commands',
            issue: 'keychain-locked',
        });
        locked = false;
        expect((await readSecretsStatus(host())).vaults[0]).toMatchObject({
            use: 'commands',
            issue: null,
        });
    });

    test('secondary fields report an extra env name and schema entry', async () => {
        const status = await connectSecrets(host(), {
            ...connect,
            secondaryFields: [{ fieldId: 'username', itemId: apiKey.id, label: 'username' }],
        });
        expect(status.vaults[0]).toMatchObject({
            items: [
                { envName: 'DUMMY_API_KEY', title: 'Dummy API Key' },
                { envName: 'DUMMY_API_KEY_USERNAME', title: 'Dummy API Key' },
            ],
        });
        const schema = await readFile(
            join(secretsPaths(dataRoot, 'srv_1').schemaDir, '.env.schema'),
            'utf8'
        );
        expect(schema).toContain(
            `DUMMY_API_KEY_USERNAME=op("op://${vault.id}/${apiKey.id}/username")`
        );
    });

    test('refresh replaces the items, keeps the token, and reinstalls a missing runtime', async () => {
        await connectSecrets(host(), connect);
        const status = await refreshSecretItems(host(), {
            items: [apiKey, { field: 'password', id: 'item0000000000000000000002', title: 'npm' }],
            kind: 'refresh-items',
            secondaryFields: [],
            vaultId: vault.id,
        });
        expect(status.vaults[0]).toMatchObject({
            use: 'commands',
            items: [
                { envName: 'DUMMY_API_KEY', title: 'Dummy API Key' },
                { envName: 'NPM', title: 'npm' },
            ],
            serviceAccountName: connect.serviceAccountName,
        });
        expect(installs).toBe(2);
        expect(stored.get('srv_1_' + vault.id)).toBe(token);
        const schema = await readFile(
            join(secretsPaths(dataRoot, 'srv_1').schemaDir, '.env.schema'),
            'utf8'
        );
        expect(schema).toContain(`NPM=op("op://${vault.id}/item0000000000000000000002/password")`);
    });

    test('refresh refuses another vault and a Computer with no connection', async () => {
        const refresh: Extract<ComputerSecretsOperation, { kind: 'refresh-items' }> = {
            items: [],
            kind: 'refresh-items',
            secondaryFields: [],
            vaultId: vault.id,
        };
        await expect(refreshSecretItems(host(), refresh)).rejects.toThrow('not connected');
        await connectSecrets(host(), connect);
        await expect(
            refreshSecretItems(host(), { ...refresh, vaultId: 'othervault0000000000000001' })
        ).rejects.toThrow('not connected');
    });

    test('disconnect forgets the token and the generated files', async () => {
        await connectSecrets(host(), connect);
        expect(await disconnectSecrets(host(), vault.id)).toEqual(notConnected);
        expect(stored.size).toBe(0);
        await expect(stat(secretsPaths(dataRoot, 'srv_1').root)).rejects.toThrow();
    });
});

const web = { id: 'vault0002', name: 'Logins' };
const browserRoot = () => join(dataRoot, 'servers', 'srv_1', 'browser');
const browserEntries = () =>
    browserVaults(browserRoot(), new AbortController().signal, host().keychain);
const listKeys = async () => {
    const child = Bun.spawn([secretsPaths(dataRoot, 'srv_1').wrapper, '--list'], {
        stdout: 'pipe',
    });
    const result = await new Response(child.stdout).text();
    expect(await child.exited).toBe(0);
    return result;
};
test('editing one vault does not leak browser-only fields or disturb another grant', async () => {
    await connectSecrets(host(), connect);
    const fields = [{ ...apiKey, title: 'Shop' }];
    const both = await connectSecrets(host(), {
        ...connect,
        items: fields,
        vault: web,
        use: 'browser',
    });
    expect(both.vaults).toHaveLength(2);
    expect(both.vaults[1]?.items).toEqual([]);
    expect(await listKeys()).toBe('DUMMY_API_KEY\n');
    const [source] = await browserEntries();
    expect(source).toBeDefined();
    const refresh = {
        items: fields,
        secondaryFields: [],
        kind: 'refresh-items' as const,
        vaultId: web.id,
    };
    await refreshSecretItems(host(), { ...refresh, use: 'both' });
    expect(await listKeys()).toBe('DUMMY_API_KEY\nSHOP\n');
    expect(await browserEntries()).toHaveLength(1);
    await refreshSecretItems(host(), { ...refresh, use: 'commands' });
    expect(await browserEntries()).toHaveLength(0);
    await expect(source?.get('x')).rejects.toThrow('access changed');
    await disconnectSecrets(host(), vault.id);
    expect(stored.size).toBe(1);
    expect(await listKeys()).toBe('SHOP\n');
});

test('duplicate vaults and conflicting names cannot overwrite an existing connection', async () => {
    await connectSecrets(host(), connect);
    await expect(connectSecrets(host(), connect)).rejects.toThrow('already connected');
    await expect(connectSecrets(host(), { ...connect, vault: web })).rejects.toThrow('Two vaults');
    expect(stored.size).toBe(1);
    expect(await listKeys()).toBe('DUMMY_API_KEY\n');
});

test('upgrading a single-vault Computer preserves the old token and command names', async () => {
    const paths = secretsPaths(dataRoot, 'srv_1');
    const now = new Date().toISOString();
    stored.set('srv_1', token);
    await mkdir(join(paths.root, 'schema'), { recursive: true });
    await writeFile(
        join(paths.root, 'state.json'),
        JSON.stringify({
            account: connect.account,
            vault,
            serviceAccountName: connect.serviceAccountName,
            connectedAt: now,
            itemsRefreshedAt: now,
            items: [{ envName: 'OLD_KEY', title: 'Old key' }],
        })
    );
    await writeFile(
        join(paths.root, 'schema', '.env.schema'),
        `OLD_KEY=op("op://${vault.id}/${apiKey.id}/credential")\n`
    );
    expect(await browserEntries()).toHaveLength(0);
    await connectSecrets(host(), { ...connect, vault: web, use: 'browser' });
    expect(await listKeys()).toBe('OLD_KEY\n');
    expect(await browserEntries()).toHaveLength(1);
    await disconnectSecrets(host(), web.id);
    expect(stored.get('srv_1')).toBe(token);
    expect(await listKeys()).toBe('OLD_KEY\n');
    await disconnectSecrets(host(), vault.id);
    expect(stored.size).toBe(0);
});
