import { expect, test } from 'bun:test';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { browserVaults } from './login-items.ts';
import { connectSecrets, type SecretsHost, secretsPaths } from './store.ts';

const sdkFixture = `
export const ItemCategory = { Login: 'Login' };
export const ItemState = { Active: 'active' };
export function createClient({ auth }) {
    if (auth !== 'private-fixture') throw new Error('Incorrect token');
    const login = {
        id: 'login',
        title: 'Work',
        vaultId: 'vault0001',
        category: 'Login',
        state: 'active',
        websites: [{ url: 'https://store.test', autofillBehavior: 'ExactDomain' }],
        fields: [
            { id: 'password', value: 'test-password' },
            { id: 'username', value: 'test-user' },
        ],
    };
    return {
        items: {
            list: async () => [
                login,
                { ...login, state: 'archived' },
                { ...login, category: 'Password' },
                { ...login, vaultId: 'other' },
            ],
            get: async (vault, id) => {
                if (id !== 'login') throw new Error('sensitive output ' + auth);
                return login;
            },
        },
    };
}
`;

test('only active Login titles and sites leave the SDK lookup, and errors do not reveal credentials', async () => {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-website-logins-'));
    const serverId = 'srv_proof';
    const host: SecretsHost = {
        dataRoot,
        serverId,
        async installRuntime(root) {
            const dir = join(root, 'node_modules', '@1password', 'sdk');
            await mkdir(dir, { recursive: true });
            await writeFile(
                join(dir, 'package.json'),
                JSON.stringify({ type: 'module', exports: './index.mjs' })
            );
            await writeFile(join(dir, 'index.mjs'), sdkFixture);
        },
        keychain: {
            path: 'unused',
            async delete() {},
            async write() {},
            async probe() {
                return 'present';
            },
            async read() {
                return 'private-fixture';
            },
        },
    };
    try {
        await connectSecrets(host, {
            kind: 'connect',
            account: 'example.test',
            serviceAccountName: 'fixture',
            vault: { name: 'Web', id: 'vault0001' },
            token: 'private-fixture',
            use: 'browser',
            items: [],
            secondaryFields: [],
        });
        const root = join(secretsPaths(dataRoot, serverId).root, '..', 'browser');
        const [vault] = await browserVaults(root, new AbortController().signal, host.keychain);
        expect(await vault.list()).toEqual([
            {
                id: 'login',
                title: 'Work',
                websites: [{ url: 'https://store.test', autofillBehavior: 'ExactDomain' }],
            },
        ]);
        expect(await vault.get('login')).toMatchObject({
            username: 'test-user',
            password: 'test-password',
        });
        await expect(vault.get('missing')).rejects.toThrow(
            'Could not read the 1Password login. Check vault access and refresh the connection.'
        );
    } finally {
        await rm(dataRoot, { recursive: true, force: true });
    }
});
