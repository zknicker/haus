import { homedir } from 'node:os';
import { join } from 'node:path';

export const secretsKeychainService = 'haus.computer.1password';

export const securityPath = '/usr/bin/security';

export const keychainItemNotFoundExitCode = 44;

export type KeychainTokenState = 'locked' | 'missing' | 'present';

export interface SecretsKeychain {
    delete(account: string): Promise<void>;
    path: string;
    probe(account: string): Promise<KeychainTokenState>;
    read(account: string): Promise<string | null>;
    write(account: string, token: string): Promise<void>;
}

export class KeychainLockedError extends Error {
    constructor() {
        super("This Computer's Keychain is locked. Log in on the Computer to unlock it.");
        this.name = 'KeychainLockedError';
    }
}

export function loginKeychain(path = join(homedir(), 'Library/Keychains/login.keychain-db')) {
    return {
        path,
        async write(account: string, token: string) {
            if (!(/^[A-Za-z0-9_-]+$/.test(account) && /^ops_[A-Za-z0-9+/=_-]+$/.test(token))) {
                throw new Error('Refusing to store a malformed 1Password token.');
            }
            const result = await run(['-i'], {
                stdin: `add-generic-password -U -s ${secretsKeychainService} -a ${account} -w ${token} ${quote(path)}\n`,
            });
            if (result.exitCode !== 0) {
                throw new Error('Could not save the 1Password token to the macOS Keychain.');
            }
        },
        async probe(account: string) {
            const result = await run(findTokenArgs(account, path), { stdout: 'ignore' });
            return tokenState(result.exitCode);
        },
        async read(account: string) {
            const result = await run(findTokenArgs(account, path));
            const state = tokenState(result.exitCode);
            if (state === 'missing') {
                return null;
            }
            if (state === 'locked') {
                throw new KeychainLockedError();
            }
            return result.stdout.trim() || null;
        },
        async delete(account: string) {
            const result = await run([
                'delete-generic-password',
                '-s',
                secretsKeychainService,
                '-a',
                account,
                path,
            ]);
            if (result.exitCode !== 0 && result.exitCode !== keychainItemNotFoundExitCode) {
                throw new Error('Could not remove the 1Password token from the macOS Keychain.');
            }
        },
    } satisfies SecretsKeychain;
}

export function tokenState(exitCode: number) {
    if (exitCode === 0) {
        return 'present' satisfies KeychainTokenState;
    }
    return (
        exitCode === keychainItemNotFoundExitCode ? 'missing' : 'locked'
    ) satisfies KeychainTokenState;
}

function findTokenArgs(account: string, path: string) {
    return ['find-generic-password', '-s', secretsKeychainService, '-a', account, '-w', path];
}

async function run(args: string[], options: { stdin?: string; stdout?: 'ignore' } = {}) {
    const child = Bun.spawn([securityPath, ...args], {
        stderr: 'ignore',
        stdin: options.stdin === undefined ? 'ignore' : new TextEncoder().encode(options.stdin),
        stdout: options.stdout ?? 'pipe',
    });
    const [stdout, exitCode] = await Promise.all([
        child.stdout ? new Response(child.stdout).text() : Promise.resolve(''),
        child.exited,
    ]);
    return { exitCode, stdout };
}

function quote(value: string) {
    return `"${value.replaceAll('"', '\\"')}"`;
}
