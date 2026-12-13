import { randomInt } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    type ComputerLoginGrantStatus,
    type ComputerLoginPurpose,
    computerLoginGrantsTable,
} from '../postgres/schema.ts';
import { computerLoginError } from './login-errors.ts';
import { hashComputerSecret } from './service.ts';

type LoginTransaction = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];
type ComputerLoginGrant = typeof computerLoginGrantsTable.$inferSelect;

const computerLoginCodeAlphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function normalizeComputerLoginUserCode(value: string) {
    const normalized = value.replace(/[\s-]/gu, '').toUpperCase();
    return /^[A-HJ-NP-Z2-9]{8}$/u.test(normalized) ? normalized : null;
}

export function createComputerLoginUserCode() {
    let code = '';
    for (let index = 0; index < 8; index += 1) {
        code += computerLoginCodeAlphabet[randomInt(computerLoginCodeAlphabet.length)];
    }
    return code;
}

export function requireComputerLoginUserCode(value: string) {
    const normalized = normalizeComputerLoginUserCode(value);
    if (!normalized) {
        throw computerLoginError('computer_login_malformed');
    }
    return normalized;
}

export async function lockComputerLoginGrant(tx: LoginTransaction, normalizedUserCode: string) {
    const [grant] = await tx
        .select()
        .from(computerLoginGrantsTable)
        .where(eq(computerLoginGrantsTable.userCodeHash, hashComputerSecret(normalizedUserCode)))
        .for('update');
    return grant;
}

export function assertComputerLoginGrant(
    grant: ComputerLoginGrant | undefined
): asserts grant is ComputerLoginGrant {
    if (!grant) {
        throw computerLoginError('computer_login_not_found');
    }
}

export async function expireComputerLoginGrant(tx: LoginTransaction, id: string) {
    await tx
        .update(computerLoginGrantsTable)
        .set({ status: 'expired' })
        .where(eq(computerLoginGrantsTable.id, id));
}

export function loginStatus(status: ComputerLoginGrantStatus, purpose: ComputerLoginPurpose) {
    return purpose === 'setup' ? { purpose, status } : { status };
}
