export type Payload = unknown;

export function field(value: Payload, key: string) {
    return (
        value !== null && typeof value === 'object' && !Array.isArray(value)
            ? (value as Record<string, unknown>)[key]
            : undefined
    ) satisfies Payload;
}

export function text(value: Payload, key: string) {
    const read = field(value, key);
    return typeof read === 'string' ? read : null;
}

export function count(value: Payload, key: string) {
    const read = field(value, key);
    return typeof read === 'number' && Number.isFinite(read) ? read : null;
}

export function flag(value: Payload, key: string) {
    const read = field(value, key);
    return typeof read === 'boolean' ? read : null;
}

export function list(value: Payload, key: string) {
    const read = field(value, key);
    return Array.isArray(read) ? read : [];
}

export function login(value: Payload, key: string) {
    return text(field(value, key), 'login');
}

export function labelNames(value: Payload) {
    return list(value, 'labels')
        .map((label) => text(label, 'name'))
        .filter((name): name is string => name !== null);
}

export function pullNumbers(value: Payload) {
    return list(value, 'pull_requests')
        .map((pull) => count(pull, 'number'))
        .filter((number): number is number => number !== null);
}
