import { basename, dirname } from 'node:path';
import { z } from 'zod';
import { runtimeSearchPath } from '../runtime-discovery.ts';
import { loginKeychain, type SecretsKeychain } from './keychain.ts';
import { readVaults, secretsPaths, tokenAccount } from './vault-state.ts';

const loginSchema = z.object({
    id: z.string(),
    title: z.string(),
    websites: z.array(z.object({ url: z.string(), autofillBehavior: z.string() })),
});
const credentialsSchema = loginSchema.extend({ username: z.string(), password: z.string().min(1) });
export type LoginItem = z.infer<typeof loginSchema>;
export type LoginCredentials = z.infer<typeof credentialsSchema>;

export interface LoginVault {
    list(): Promise<LoginItem[]>;
    get(id: string): Promise<LoginCredentials>;
}

export async function browserVaults(
    browserRoot: string,
    signal: AbortSignal,
    keychain: SecretsKeychain = loginKeychain()
) {
    const server = dirname(browserRoot);
    const serverId = basename(server);
    const paths = secretsPaths(dirname(dirname(server)), serverId);
    const entries = await readVaults(paths);
    return entries
        .filter((entry) => entry.use !== 'commands')
        .map((entry) => {
            const account = tokenAccount(serverId, entry);
            async function checkAccess() {
                const active = await readVaults(paths);
                if (
                    !active.some(
                        (v) =>
                            v.vault.id === entry.vault.id &&
                            v.use !== 'commands' &&
                            v.connectedAt === entry.connectedAt
                    )
                ) {
                    throw new Error('Browser autofill access changed. Look up the login again.');
                }
            }
            async function query(itemId?: string) {
                await checkAccess();
                const token = await keychain.read(account);
                if (!token) {
                    throw new Error(
                        'The 1Password connection is missing. Ask the Server Owner to reconnect the vault.'
                    );
                }
                const reply = await runSdk(
                    paths.root,
                    { token, vaultId: entry.vault.id, itemId },
                    signal
                );
                await checkAccess();
                return reply;
            }
            return {
                async list() {
                    return parseReply(z.array(loginSchema), await query());
                },
                async get(id: string) {
                    return parseReply(credentialsSchema, await query(id));
                },
            };
        });
}

const sdkProgram = `
import { readFileSync } from 'node:fs';
import { createClient, ItemCategory, ItemState } from '@1password/sdk';
const { token, vaultId, itemId } = JSON.parse(readFileSync(0, 'utf8'));
const { items } = await createClient({
    auth: token,
    integrationName: 'Haus Computer',
    integrationVersion: '1.0.0',
});
const overview = ({ id, title, websites }) => ({ id, title, websites });
const login = (item) => item.vaultId === vaultId && item.category === ItemCategory.Login;
if (itemId) {
    const item = await items.get(vaultId, itemId);
    if (!login(item) || item.id !== itemId) process.exit(1);
    const field = (id) => item.fields.find((f) => f.id === id)?.value ?? '';
    process.stdout.write(
        JSON.stringify({
            ...overview(item),
            username: field('username'),
            password: field('password'),
        })
    );
} else {
    const rows = await items.list(vaultId);
    process.stdout.write(
        JSON.stringify(rows.filter((i) => login(i) && i.state === ItemState.Active).map(overview))
    );
}
`;

const failure =
    'Could not read the 1Password login. Check vault access and refresh the connection.';
async function runSdk(
    root: string,
    input: { token: string; vaultId: string; itemId?: string },
    signal: AbortSignal
) {
    const path = runtimeSearchPath();
    const node = Bun.which('node', { PATH: path });
    if (!node) {
        throw new Error('Browser autofill needs Node.js on this Computer.');
    }
    signal.throwIfAborted();
    try {
        const child = Bun.spawn([node, '--input-type=module', '--eval', sdkProgram], {
            cwd: root,
            env: { PATH: path, HOME: process.env.HOME ?? '' },
            signal,
            timeout: 20000,
            stdin: new TextEncoder().encode(JSON.stringify(input)),
            stdout: 'pipe',
            stderr: 'ignore',
        });
        const [code, output] = await Promise.all([child.exited, new Response(child.stdout).text()]);
        if (code === 0) {
            const data: unknown = JSON.parse(output);
            return data;
        }
    } catch {
        signal.throwIfAborted();
    }
    throw new Error(failure);
}

function parseReply<T>(schema: z.ZodType<T>, raw: unknown) {
    const result = schema.safeParse(raw);
    if (!result.success) {
        throw new Error(failure);
    }
    return result.data;
}
