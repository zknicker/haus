import { createHash, randomBytes } from 'node:crypto';

const tokenByteLength = 32;

export function createInvitationToken(): string {
    return randomBytes(tokenByteLength).toString('base64url');
}

export function hashInvitationToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
}
