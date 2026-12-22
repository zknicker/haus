import { rm } from 'node:fs/promises';
import {
    type ComputerSecretsOperation,
    type ComputerSecretsStatus,
    type ComputerVault,
    maxComputerVaults,
} from '@haus/api';
import type { SecretsKeychain } from './keychain.ts';
import { secretBindings } from './render.ts';
import { isSecretsRuntimeInstalled } from './runtime.ts';
import {
    readVaults,
    saveVaults,
    type SavedVault,
    secretsPaths,
    tokenAccount,
} from './vault-state.ts';

export { secretsPaths } from './vault-state.ts';

export interface SecretsHost {
    dataRoot: string;
    installRuntime(root: string): Promise<void>;
    keychain: SecretsKeychain;
    serverId: string;
}

type ConnectOperation = Extract<ComputerSecretsOperation, { kind: 'connect' }>;
type RefreshOperation = Extract<ComputerSecretsOperation, { kind: 'refresh-items' }>;

export async function readSecretsStatus(host: Omit<SecretsHost, 'installRuntime'>) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    const entries = await readVaults(paths);
    const vaults = await Promise.all(
        entries.map(async (entry) => {
            const {
                bindings,
                account,
                connectedAt,
                itemsRefreshedAt,
                serviceAccountName,
                use,
                vault,
            } = entry;
            const issue = isSecretsRuntimeInstalled(paths.root)
                ? await host.keychain.probe(tokenAccount(host.serverId, entry))
                : 'runtime-missing';
            return {
                account,
                connectedAt,
                itemsRefreshedAt,
                serviceAccountName,
                use,
                vault,
                items: bindings.map(({ envName, title }) => ({ envName, title })),
                issue: vaultIssues[issue],
            } satisfies ComputerVault;
        })
    );
    return { provider: '1password', vaults } satisfies ComputerSecretsStatus;
}

const vaultIssues = {
    present: null,
    'runtime-missing': 'runtime-missing',
    missing: 'token-missing',
    locked: 'keychain-locked',
} as const;

export async function connectSecrets(host: SecretsHost, operation: ConnectOperation) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    const entries = await readVaults(paths);
    if (entries.some((entry) => entry.vault.id === operation.vault.id)) {
        throw new Error('That vault is already connected.');
    }
    if (entries.length >= maxComputerVaults) {
        throw new Error('Disconnect a vault before adding another.');
    }
    const now = new Date().toISOString();
    const entry: SavedVault = {
        account: operation.account,
        connectedAt: now,
        itemsRefreshedAt: now,
        bindings: commandBindings(operation, operation.vault.id, operation.use),
        serviceAccountName: operation.serviceAccountName,
        vault: operation.vault,
        use: operation.use,
        legacyKey: false,
    };
    await host.installRuntime(paths.root);
    const account = tokenAccount(host.serverId, entry);
    await host.keychain.write(account, operation.token);
    try {
        await saveVaults(paths, host, [...entries, entry]);
    } catch (error) {
        await host.keychain.delete(account);
        throw error;
    }
    return readSecretsStatus(host);
}

export async function refreshSecretItems(host: SecretsHost, operation: RefreshOperation) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    const entries = await readVaults(paths);
    const entry = connectedVault(entries, operation.vaultId);
    const use = operation.use ?? entry.use;
    await host.installRuntime(paths.root);
    const updated = {
        ...entry,
        use,
        bindings: commandBindings(operation, entry.vault.id, use),
        itemsRefreshedAt: new Date().toISOString(),
    };
    await saveVaults(
        paths,
        host,
        entries.map((v) => (v === entry ? updated : v))
    );
    return readSecretsStatus(host);
}

export async function disconnectSecrets(host: SecretsHost, vaultId: string) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    const entries = await readVaults(paths);
    const entry = connectedVault(entries, vaultId);
    const remaining = entries.filter((v) => v !== entry);
    await host.keychain.delete(tokenAccount(host.serverId, entry));
    if (remaining.length) {
        await saveVaults(paths, host, remaining);
    } else {
        await rm(paths.root, { force: true, recursive: true });
    }
    return readSecretsStatus(host);
}

function connectedVault(entries: SavedVault[], id: string) {
    const entry = entries.find((v) => v.vault.id === id);
    if (!entry) {
        throw new Error('That vault is not connected on this Computer.');
    }
    return entry;
}
function commandBindings(
    operation: ConnectOperation | RefreshOperation,
    id: string,
    use: SavedVault['use']
) {
    return use === 'browser' ? [] : secretBindings(id, operation.items, operation.secondaryFields);
}
