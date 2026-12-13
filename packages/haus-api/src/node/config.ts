import { createHash } from 'node:crypto';

function sortValue(value: unknown) {
    if (Array.isArray(value)) {
        const items: unknown[] = value.map(sortValue);
        return items;
    }

    if (value && typeof value === 'object') {
        const entries: Record<string, unknown> = Object.fromEntries(
            Object.entries(value as Record<string, unknown>)
                .sort(([left], [right]) => left.localeCompare(right))
                .map(([key, child]) => [key, sortValue(child)])
        );
        return entries;
    }

    return value;
}

export function toCanonicalAgentRuntimeConfigJson(value: unknown) {
    return JSON.stringify(sortValue(value));
}

export function hashAgentRuntimeConfig(value: unknown) {
    return createHash('sha256').update(toCanonicalAgentRuntimeConfigJson(value)).digest('hex');
}
