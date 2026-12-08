import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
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
import { type SecretsKeychain, secretsKeychainService } from './keychain.ts';
import { renderSecretsSchema, renderSecretsWrapper, secretBindings } from './render.ts';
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
): Promise<ComputerSecretsStatus> {
    const paths = secretsPaths(host.dataRoot, host.serverId);
    const state = await readState(paths.state);
    if (!state) {
        return { connected: false, provider: '1password' };
    }
    return {
        ...state,
        connected: true,
        issue: await readIssue(host, paths.root),
        provider: '1password',
    };
}

export async function connectSecrets(
    host: SecretsHost,
    operation: ConnectOperation
): Promise<ComputerSecretsStatus> {
    const paths = secretsPaths(host.dataRoot, host.serverId);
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

export async function refreshSecretItems(
    host: SecretsHost,
    operation: RefreshOperation
): Promise<ComputerSecretsStatus> {
    const paths = secretsPaths(host.dataRoot, host.serverId);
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

export async function disconnectSecrets(host: SecretsHost): Promise<ComputerSecretsStatus> {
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
    await mkdir(paths.schemaDir, { mode: 0o700, recursive: true });
    await mkdir(paths.binDir, { mode: 0o700, recursive: true });
    await writeFile(join(paths.schemaDir, '.env.schema'), renderSecretsSchema(bindings), {
        mode: 0o600,
    });
    await writeFile(
        paths.wrapper,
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
    await chmod(paths.wrapper, 0o700);
    const next: SecretsState = {
        ...state,
        items: bindings.map(({ envName, title }) => ({ envName, title })),
    };
    await writeFile(paths.state, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
}

async function readIssue(
    host: Pick<SecretsHost, 'keychain' | 'serverId'>,
    root: string
): Promise<ComputerSecretsIssue | null> {
    if (!isSecretsRuntimeInstalled(root)) {
        return 'runtime-missing';
    }
    return (await host.keychain.probe(host.serverId)) === 'locked' ? 'keychain-locked' : null;
}

async function readState(path: string): Promise<SecretsState | null> {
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
