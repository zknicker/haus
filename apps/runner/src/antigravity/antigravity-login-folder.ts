import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { chmod, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const privateMode = 0o700;
const tokenName = 'antigravity-cli/antigravity-oauth-token';
const loginMark = 'haus-login';

export function antigravityLoginFolder(dataDir: string, loginId: string) {
    const home = join(loginsFolder(dataDir), loginId);
    const geminiDir = join(home, '.gemini');
    return { geminiDir, home, token: antigravityToken(geminiDir) };
}

export function antigravityToken(geminiDir: string) {
    return join(geminiDir, tokenName);
}

// WARNING: the CLI opens Google's page itself with any `open` on PATH, and on macOS it ignores BROWSER.
export function antigravityLoginEnvironment(home: string) {
    return {
        ...antigravityFileStorage,
        HOME: home,
        LANG: 'en_US.UTF-8',
        PATH: join(home, 'no-programs'),
        TMPDIR: home,
    };
}

export const antigravityFileStorage = {
    AGY_CLI_DISABLE_AUTO_UPDATE: 'true',
    AGY_CLI_FORCE_FILE_TOKEN_STORAGE: '1',
    SSH_CONNECTION: '127.0.0.1 0 127.0.0.1 0',
};

export async function createLoginFolder(dataDir: string, loginId: string) {
    const folder = antigravityLoginFolder(dataDir, loginId);
    await mkdir(folder.geminiDir, { mode: privateMode, recursive: true });
    await chmod(folder.home, privateMode);
    await mkdir(profilesFolder(dataDir, loginId), { mode: privateMode, recursive: true });
    return folder;
}

export async function holdsLogin(token: string) {
    return await stat(token).then(
        (file) => file.isFile() && file.size > 0,
        () => false
    );
}

export async function markProfile(dataDir: string, loginId: string, profile: string) {
    const profiles = profilesFolder(dataDir, loginId);
    await mkdir(profiles, { mode: privateMode, recursive: true });
    await writeFile(join(profiles, createHash('sha256').update(profile).digest('hex')), profile);
    await writeFile(join(profile, loginMark), loginId);
}

export async function clearProfile(profile: string) {
    await rm(antigravityToken(profile), { force: true });
    await rm(join(profile, loginMark), { force: true });
}

export async function deleteLogin(dataDir: string, loginId: string) {
    const profiles = profilesFolder(dataDir, loginId);
    for (const name of await names(profiles)) {
        const profile = await readFile(join(profiles, name), 'utf8');
        if ((await readMark(profile)) === loginId) {
            await clearProfile(profile);
        }
    }
    await rm(antigravityLoginFolder(dataDir, loginId).home, { force: true, recursive: true });
}

// WARNING: the CLI makes the folder again when it refreshes a login that was deleted while it ran.
export async function deleteLoginMadeAgain(dataDir: string, loginId: string) {
    if (!existsSync(profilesFolder(dataDir, loginId))) {
        await deleteLogin(dataDir, loginId);
    }
}

export function listLogins(dataDir: string) {
    return names(loginsFolder(dataDir));
}

function loginsFolder(dataDir: string) {
    return join(dataDir, 'antigravity', 'logins');
}

function profilesFolder(dataDir: string, loginId: string) {
    return join(antigravityLoginFolder(dataDir, loginId).home, 'profiles');
}

function readMark(profile: string) {
    return readFile(join(profile, loginMark), 'utf8').catch(ifMissing(null));
}

function names(folder: string) {
    return readdir(folder).catch(ifMissing<string[]>([]));
}

function ifMissing<Value>(value: Value) {
    return (error: NodeJS.ErrnoException) => {
        if (error.code !== 'ENOENT') {
            throw error;
        }
        return value;
    };
}
