import { importPKCS8, SignJWT } from 'jose';

const tokenLifetimeMs = 40 * 60 * 1000;
const minimumRefreshMs = 20 * 60 * 1000;

export interface ApnsCredentials {
    keyId: string;
    privateKey: string;
    teamId: string;
}

export class ApnsProviderToken {
    private cached: { expiresAt: number; issuedAt: number; token: string } | null = null;

    private constructor(
        private readonly credentials: ApnsCredentials,
        private readonly key: CryptoKey,
        private readonly now: () => number
    ) {}

    static async create(
        credentials: ApnsCredentials,
        now: () => number = Date.now
    ): Promise<ApnsProviderToken> {
        const key = await importPKCS8(normalizePem(credentials.privateKey), 'ES256');
        return new ApnsProviderToken(credentials, key, now);
    }

    async current(): Promise<string> {
        const now = this.now();
        if (this.cached && this.cached.expiresAt > now) {
            return this.cached.token;
        }
        const token = await new SignJWT({})
            .setProtectedHeader({ alg: 'ES256', kid: this.credentials.keyId })
            .setIssuer(this.credentials.teamId)
            .setIssuedAt(Math.floor(now / 1000))
            .sign(this.key);
        this.cached = { expiresAt: now + tokenLifetimeMs, issuedAt: now, token };
        return token;
    }

    invalidate(): boolean {
        if (this.cached && this.now() - this.cached.issuedAt < minimumRefreshMs) {
            return false;
        }
        this.cached = null;
        return true;
    }
}

function normalizePem(value: string) {
    const trimmed = value.trim();
    return trimmed.includes('\n') ? trimmed : trimmed.replaceAll('\\n', '\n');
}
