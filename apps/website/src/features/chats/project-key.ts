import { taskKeyPrefixSchema } from '@haus/api';

export function normalizeProjectKey(value: string) {
    return value.trim().toUpperCase();
}

export function projectKeyIssue(key: string) {
    if (key.length === 0) {
        return null;
    }
    const parsed = taskKeyPrefixSchema.safeParse(key);
    return parsed.success ? null : (parsed.error.issues[0]?.message ?? null);
}
