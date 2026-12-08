import { randomBytes } from 'node:crypto';

const randomByteLength = 12;

export function createOpaqueId(prefix: string): string {
    return `${prefix}_${randomBytes(randomByteLength).toString('base64url')}`;
}
