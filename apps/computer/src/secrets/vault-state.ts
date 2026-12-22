import {
    mkdir,
    mkdtemp,
    readFile,
    readlink,
    rename,
    rm,
    symlink,
    writeFile,
} from 'node:fs/promises';
import { join, basename } from 'node:path';
import { computerVaultSchema, computerSecretItemSchema, maxComputerVaults } from '@haus/api';
import { z } from 'zod';
import { secretsKeychainService } from './keychain.ts';
import { renderSecretsWrapper, renderSecretsSchema } from './render.ts';
import { secretsVarlockBin } from './runtime.ts';

const bindingSchema = computerSecretItemSchema.extend({
    reference: z.string().regex(/^op:\/\/[a-z0-9]+\/[a-z0-9]+\/[A-Za-z0-9_-]+$/),
});
const savedVault = computerVaultSchema.omit({ issue: true, items: true }).extend({
    legacyKey: z.boolean(),
    bindings: z.array(bindingSchema).max(200),
});
const savedVaults = z.array(savedVault).max(maxComputerVaults);
export type SavedVault = z.infer<typeof savedVault>;
const legacy = computerVaultSchema.omit({ issue: true, use: true });

export function secretsPaths(dataRoot: string, serverId: string) {
    const root = join(dataRoot, 'servers', serverId, 'secrets');
    return {
        binDir: join(root, 'bin'),
        root,
        schemaDir: join(root, 'current'),
        state: join(root, 'current', 'state.json'),
        wrapper: join(root, 'bin', 'haus-secrets'),
    };
}
type Paths = ReturnType<typeof secretsPaths>;

export function tokenAccount(serverId: string, entry: SavedVault) {
    return entry.legacyKey ? serverId : `${serverId}_${entry.vault.id}`;
}

export async function readVaults(paths: Paths) {
    const current = await optionalFile(paths.state);
    if (current !== null) {
        return savedVaults.parse(JSON.parse(current));
    }
    const prior = await optionalFile(join(paths.root, 'state.json'));
    if (prior === null) {
        return [];
    }
    const { items, ...entry } = legacy.parse(JSON.parse(prior));
    const schema = await readFile(join(paths.root, 'schema', '.env.schema'), 'utf8');
    const refs = new Map(
        Array.from(schema.matchAll(/^([A-Z0-9_]+)=op\("([^"]+)"\)$/gm), (m) => [m[1], m[2]])
    );
    return [
        savedVault.parse({
            ...entry,
            legacyKey: true,
            use: 'commands',
            bindings: items.map((item) => ({ ...item, reference: refs.get(item.envName) })),
        }),
    ];
}

export async function saveVaults(
    paths: Paths,
    host: { keychain: { path: string }; serverId: string },
    entries: SavedVault[]
) {
    const checked = savedVaults.parse(entries);
    const commands = checked.filter((v) => v.use !== 'browser');
    const bindings = commands.flatMap((v) => v.bindings);
    const taken = new Set<string>();
    for (const { envName } of bindings) {
        if (taken.has(envName)) {
            throw new Error(
                `Two vaults supply ${envName}. Rename one item in 1Password and try again.`
            );
        }
        taken.add(envName);
    }
    await mkdir(paths.binDir, { recursive: true, mode: 0o700 });
    const previous = await readlink(paths.schemaDir).catch(missing);
    const dir = await mkdtemp(join(paths.root, 'config-'));
    const wrapper = renderSecretsWrapper({
        accounts: commands.map((v) => tokenAccount(host.serverId, v)),
        bindings,
        keychainPath: host.keychain.path,
        schemaDir: dir,
        service: secretsKeychainService,
        varlockPath: secretsVarlockBin(paths.root),
    });
    try {
        await writeFile(join(dir, 'state.json'), JSON.stringify(checked), { mode: 0o600 });
        await writeFile(
            join(dir, '.env.schema'),
            renderSecretsSchema(
                commands[0]?.bindings ?? [],
                commands.slice(1).map((v) => v.bindings)
            ),
            { mode: 0o600 }
        );
        await writeFile(join(dir, 'haus-secrets'), wrapper, { mode: 0o700 });
        const link = join(paths.root, `next-${crypto.randomUUID()}`);
        await symlink(basename(dir), link);
        await rename(link, paths.schemaDir);
        if (!previous) {
            const binLink = join(paths.binDir, `next-${crypto.randomUUID()}`);
            await symlink('../current/haus-secrets', binLink);
            await rename(binLink, paths.wrapper);
        }
    } catch (error) {
        if (!previous) {
            await rm(paths.schemaDir, { force: true });
        }
        await rm(dir, { recursive: true, force: true });
        throw error;
    }
    if (previous && /^config-[a-zA-Z0-9]+$/.test(previous)) {
        await rm(join(paths.root, previous), { force: true, recursive: true }).catch((error) =>
            console.warn('Could not retire old vault configuration', error)
        );
    }
}

async function optionalFile(path: string) {
    return await readFile(path, 'utf8').catch(missing);
}
function missing(error: unknown) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
        return null;
    }
    throw error;
}
