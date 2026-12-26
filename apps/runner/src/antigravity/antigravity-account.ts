import { mkdir, readFile, symlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { RunnerModelConnection } from '@haus/api';
import type { SessionFailureTurnEvent } from '../turn/turn-event.ts';
import { SessionFailureError } from '../turn/turn-failure.ts';
import {
    antigravityFileStorage,
    antigravityLoginFolder,
    antigravityToken,
    clearProfile,
    holdsLogin,
    markProfile,
} from './antigravity-login-folder.ts';
import { antigravityThisMac, usesThisMac } from './antigravity-login-this-mac.ts';

const settingsMode = 0o600;

// WARNING: call this before every launch; when the CLI refreshes a login it replaces the link with a copy.
export async function antigravityAccount(input: {
    connection: RunnerModelConnection;
    dataDir: string;
    profile: string;
}) {
    const { connection, dataDir, profile } = input;
    const { credential } = connection;
    switch (credential.kind) {
        case 'api-key':
            await clearProfile(profile);
            await chooseAuth(profile, 'gemini-api-key');
            return account({ ...antigravityFileStorage, GEMINI_API_KEY: credential.key });
        case 'antigravity-login': {
            await clearProfile(profile);
            if (usesThisMac(credential.loginId)) {
                await chooseAuth(profile, 'oauth-personal');
                return account(antigravityThisMac());
            }
            const { token } = antigravityLoginFolder(dataDir, credential.loginId);
            if (!(await holdsLogin(token))) {
                throw new SessionFailureError(antigravityRefusal(connection));
            }
            await chooseAuth(profile, 'oauth-personal');
            await markProfile(dataDir, credential.loginId, profile);
            await symlink(token, antigravityToken(profile));
            return account(antigravityFileStorage);
        }
        default:
            throw new Error(`Antigravity cannot use a ${credential.kind} connection.`);
    }
}

export function antigravityRefusal({ credential, label }: RunnerModelConnection) {
    const refusal: SessionFailureTurnEvent = {
        category: 'access',
        severity: 'error',
        title:
            credential.kind === 'api-key'
                ? `Google refused the API key for ${label}. Replace it in Settings → Models.`
                : `Google signed ${label} out. Sign in again in Settings → Models.`,
        type: 'session-failure',
    };
    return refusal;
}

function account(env: Record<string, string>) {
    return { env };
}

async function chooseAuth(profile: string, type: 'gemini-api-key' | 'oauth-personal') {
    const path = join(profile, 'antigravity-cli', 'settings.json');
    await mkdir(dirname(path), { mode: 0o700, recursive: true });
    const text = await readFile(path, 'utf8').catch((error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
            throw error;
        }
        return '{}';
    });
    const settings = JSON.parse(text) as Record<string, unknown>;
    await writeFile(path, JSON.stringify({ ...settings, auth: { type } }), { mode: settingsMode });
}
