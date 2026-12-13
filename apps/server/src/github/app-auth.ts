import { createPrivateKey } from 'node:crypto';
import { importPKCS8, SignJWT } from 'jose';

const jwtLifetimeSeconds = 9 * 60;
const issuedAtSkewSeconds = 60;
const refreshMarginSeconds = 60;

export interface GithubAppConfig {
    appId: string;
    clientId: string;
    clientSecret: string;
    privateKey: string;
    slug: string;
    webhookSecret: string;
}

export interface GithubAppEnvironment {
    HAUS_GITHUB_APP_CLIENT_ID?: string;
    HAUS_GITHUB_APP_CLIENT_SECRET?: string;
    HAUS_GITHUB_APP_ID?: string;
    HAUS_GITHUB_APP_PRIVATE_KEY?: string;
    HAUS_GITHUB_APP_SLUG?: string;
    HAUS_GITHUB_APP_WEBHOOK_SECRET?: string;
}

export function readGithubAppConfig(environment: GithubAppEnvironment) {
    const {
        HAUS_GITHUB_APP_CLIENT_ID: clientId,
        HAUS_GITHUB_APP_CLIENT_SECRET: clientSecret,
        HAUS_GITHUB_APP_ID: appId,
        HAUS_GITHUB_APP_PRIVATE_KEY: privateKey,
        HAUS_GITHUB_APP_SLUG: slug,
        HAUS_GITHUB_APP_WEBHOOK_SECRET: webhookSecret,
    } = environment;
    if (!(appId && clientId && clientSecret && privateKey && slug && webhookSecret)) {
        return null;
    }
    return {
        appId,
        clientId,
        clientSecret,
        privateKey,
        slug,
        webhookSecret,
    } satisfies GithubAppConfig | null;
}

export interface GithubAppJwtSigner {
    jwt(): Promise<string>;
}

export async function createGithubAppJwtSigner(
    credentials: Pick<GithubAppConfig, 'appId' | 'privateKey'>,
    now: () => number = Date.now
) {
    const key = await importGithubAppKey(credentials.privateKey);
    let cached: { expiresAt: number; token: string } | null = null;
    return {
        async jwt() {
            const nowSeconds = Math.floor(now() / 1000);
            if (cached && cached.expiresAt - refreshMarginSeconds > nowSeconds) {
                return cached.token;
            }
            const issuedAt = nowSeconds - issuedAtSkewSeconds;
            const expiresAt = nowSeconds + jwtLifetimeSeconds;
            const token = await new SignJWT({})
                .setProtectedHeader({ alg: 'RS256', typ: 'JWT' })
                .setIssuer(credentials.appId)
                .setIssuedAt(issuedAt)
                .setExpirationTime(expiresAt)
                .sign(key);
            cached = { expiresAt, token };
            return token;
        },
    } satisfies GithubAppJwtSigner;
}

async function importGithubAppKey(pem: string) {
    const trimmed = pem.trim();
    const normalized = trimmed.includes('\n') ? trimmed : trimmed.replaceAll('\\n', '\n');
    const pkcs8 = createPrivateKey(normalized).export({ format: 'pem', type: 'pkcs8' });
    return await importPKCS8(pkcs8.toString(), 'RS256');
}
