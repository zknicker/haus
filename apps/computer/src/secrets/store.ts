import { chmod, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    type ComputerSecretsIssue,
    type ComputerSecretsOperation,
    type ComputerSecretsStatus,
    computerSecretItemSchema,
    onePasswordAccountSchema,
    onePasswordServiceAccountNameSchema,
    onePasswordVaultSchema,
} from '@haus/api';
import { z } from 'zod';
import { KeychainLockedError, type SecretsKeychain, secretsKeychainService } from './keychain.ts';
import {
    renderSecretsSchema,
    renderSecretsWrapper,
    secretBindings,
    type SecretBinding,
} from './render.ts';
import { isSecretsRuntimeInstalled, secretsVarlockBin } from './runtime.ts';

export interface SecretsHost {
    dataRoot: string;
    installRuntime(root: string): Promise<void>;
    keychain: SecretsKeychain;
    serverId: string;
}

type ConnectOperation = Extract<ComputerSecretsOperation, { kind: 'connect' }>;
type RefreshOperation = Extract<ComputerSecretsOperation, { kind: 'refresh-items' }>;

const timestampSchema = z.iso.datetime({ offset: true });
const stateSchema = z
    .object({
        account: onePasswordAccountSchema,
        connectedAt: timestampSchema,
        items: z.array(computerSecretItemSchema).max(200),
        itemsRefreshedAt: timestampSchema,
        serviceAccountName: onePasswordServiceAccountNameSchema,
        vault: onePasswordVaultSchema,
    })
    .strict();
type SecretsState = z.infer<typeof stateSchema>;

export function secretsPaths(dataRoot: string, serverId: string) {
    const root = join(dataRoot, 'servers', serverId, 'secrets');
    return {
        binDir: join(root, 'bin'),
        root,
        schemaDir: join(root, 'schema'),
        state: join(root, 'state.json'),
        wrapper: join(root, 'bin', 'haus-secrets'),
    };
}

export async function readSecretsStatus(
    host: Pick<SecretsHost, 'dataRoot' | 'keychain' | 'serverId'>
) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    const blocked = await migrateVaults(host, paths).catch((error: unknown) => {
        if (error instanceof LockedMigration) {
            return error.state;
        }
        throw error;
    });
    const state = blocked ?? (await readState(paths.state));
    if (!state) {
        return { connected: false, provider: '1password' } satisfies ComputerSecretsStatus;
    }
    return {
        ...state,
        connected: true,
        issue: blocked ? 'keychain-locked' : await readIssue(host, paths.root),
        provider: '1password',
    } satisfies ComputerSecretsStatus;
}

export async function connectSecrets(host: SecretsHost, operation: ConnectOperation) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    await migrateVaults(host, paths);
    if (await readState(paths.state)) {
        throw new Error('Disconnect the current vault first.');
    }
    await host.installRuntime(paths.root);
    await host.keychain.write(host.serverId, operation.token);
    const now = new Date().toISOString();
    try {
        await writeConnection(host, operation.items, operation.secondaryFields, {
            account: operation.account,
            connectedAt: now,
            items: [],
            itemsRefreshedAt: now,
            serviceAccountName: operation.serviceAccountName,
            vault: operation.vault,
        });
    } catch (error) {
        await host.keychain.delete(host.serverId);
        await rm(paths.state, { force: true });
        throw error;
    }
    return readSecretsStatus(host);
}

export async function refreshSecretItems(host: SecretsHost, operation: RefreshOperation) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    await migrateVaults(host, paths);
    const state = await readState(paths.state);
    if (!state) {
        throw new Error('1Password is not connected on this Computer.');
    }
    if (state.vault.id !== operation.vaultId) {
        throw new Error('That vault is not the one connected on this Computer.');
    }
    await host.installRuntime(paths.root);
    await writeConnection(host, operation.items, operation.secondaryFields, {
        ...state,
        itemsRefreshedAt: new Date().toISOString(),
    });
    return readSecretsStatus(host);
}

export async function disconnectSecrets(host: SecretsHost) {
    await migrateVaults(host, secretsPaths(host.dataRoot, host.serverId));
    await host.keychain.delete(host.serverId);
    await rm(secretsPaths(host.dataRoot, host.serverId).root, { force: true, recursive: true });
    return readSecretsStatus(host);
}

async function writeConnection(
    host: SecretsHost,
    items: ConnectOperation['items'],
    secondaryFields: ConnectOperation['secondaryFields'],
    state: SecretsState
) {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    const bindings = secretBindings(state.vault.id, items, secondaryFields);
    await writeBindings(host, paths, state, bindings);
}

type Paths = ReturnType<typeof secretsPaths>;
type LocalHost = Omit<SecretsHost, 'installRuntime'>;

async function writeBindings(
    host: LocalHost,
    paths: Paths,
    state: SecretsState,
    bindings: SecretBinding[]
) {
    await mkdir(paths.schemaDir, { mode: 0o700, recursive: true });
    await mkdir(paths.binDir, { mode: 0o700, recursive: true });
    await writeFile(join(paths.schemaDir, '.env.schema'), renderSecretsSchema(bindings), {
        mode: 0o600,
    });
    const wrapper = join(paths.binDir, crypto.randomUUID());
    await writeFile(
        wrapper,
        renderSecretsWrapper({
            account: host.serverId,
            bindings,
            keychainPath: host.keychain.path,
            schemaDir: paths.schemaDir,
            service: secretsKeychainService,
            varlockPath: secretsVarlockBin(paths.root),
        }),
        { mode: 0o700 }
    );
    await chmod(wrapper, 0o700);
    await rename(wrapper, paths.wrapper);
    const next: SecretsState = {
        ...state,
        items: bindings.map(({ envName, title }) => ({ envName, title })),
    };
    await writeFile(paths.state, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
}

const migrating = new Map<string, Promise<void>>();
function migrateVaults(host: LocalHost, paths: Paths) {
    let work = migrating.get(paths.root);
    if (!work) {
        work = migrateVaultFile(host, paths).finally(() => migrating.delete(paths.root));
        migrating.set(paths.root, work);
    }
    return work;
}

const previousVault = stateSchema.omit({ items: true }).extend({
    legacyKey: z.boolean(),
    use: z.enum(['browser', 'commands', 'both']),
    bindings: z
        .array(
            computerSecretItemSchema.extend({
                reference: z.string().regex(/^op:\/\/[a-z0-9]+\/[a-z0-9]+\/[A-Za-z0-9_-]+$/),
            })
        )
        .max(200),
});

class LockedMigration extends KeychainLockedError {
    constructor(readonly state: SecretsState) {
        super();
    }
}
async function restoreCommandVault(
    host: LocalHost,
    paths: Paths,
    entry: z.infer<typeof previousVault>
) {
    const { legacyKey, bindings, use: _, ...state } = entry;
    if (!legacyKey) {
        const token = await host.keychain
            .read(host.serverId + '_' + state.vault.id)
            .catch((error: unknown) => {
                if (error instanceof KeychainLockedError) {
                    throw new LockedMigration({
                        ...state,
                        items: bindings.map(({ envName, title }) => ({ envName, title })),
                    });
                }
                throw error;
            });
        if (!token) {
            return false;
        }
        await host.keychain.write(host.serverId, token);
    }
    await writeBindings(host, paths, { ...state, items: [] }, bindings);
    return true;
}

async function migrateVaultFile(host: LocalHost, paths: Paths) {
    const current = join(paths.root, 'current');
    const raw = await readFile(join(current, 'state.json'), 'utf8').catch(
        (cause: NodeJS.ErrnoException) => {
            if (cause.code === 'ENOENT') {
                return null;
            }
            throw cause;
        }
    );
    if (raw === null) {
        return;
    }
    const entries = z.array(previousVault).parse(JSON.parse(raw));
    const commands = entries.filter((v) => v.use !== 'browser');
    const primary = commands.find((entry) => entry.legacyKey) ?? commands[0];
    const restored = primary && (await restoreCommandVault(host, paths, primary));
    if (!restored) {
        await rm(paths.wrapper, { force: true });
        await rm(paths.state, { force: true });
    }
    await rename(current, join(paths.root, 'retired-' + crypto.randomUUID()));
    for (const entry of entries) {
        if (!entry.legacyKey) {
            await host.keychain.delete(host.serverId + '_' + entry.vault.id);
        } else if (!restored) {
            await host.keychain.delete(host.serverId);
        }
    }
}

async function readIssue(host: Pick<SecretsHost, 'keychain' | 'serverId'>, root: string) {
    if (!isSecretsRuntimeInstalled(root)) {
        return 'runtime-missing' satisfies ComputerSecretsIssue | null;
    }
    return (await host.keychain.probe(host.serverId)) === 'locked' ? 'keychain-locked' : null;
}

async function readState(path: string) {
    let raw: string;
    try {
        raw = await readFile(path, 'utf8');
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
    return stateSchema.parse(JSON.parse(raw));
}
