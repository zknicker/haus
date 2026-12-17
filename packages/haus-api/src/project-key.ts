/**
 * The base of the key rule a new Project's key follows (specs/projects.md,
 * "Allocating a key", steps 1 and 2). Null when the name has no letter or digit:
 * the Server then takes the next free `P2`, `P3`, ... from the ledger.
 */
export function suggestProjectKey(name: string) {
    const characters = name.replaceAll(/[^A-Za-z0-9]/gu, '').toUpperCase();
    if (characters.length === 0) {
        return null;
    }
    const base = /^[0-9]/u.test(characters) ? `P${characters}` : characters;
    return base.padEnd(2, 'X').slice(0, 4);
}

/**
 * The `n`th candidate after a collision: the base with `n` appended, trimmed
 * from the end so the key stays within 5 characters.
 */
export function suffixProjectKey(base: string, n: number) {
    const suffix = String(n);
    return `${base.slice(0, 5 - suffix.length)}${suffix}`;
}

export function availableProjectKey(name: string, taken: ReadonlySet<string>) {
    const base = suggestProjectKey(name);
    if (base && !taken.has(base)) {
        return base;
    }
    for (let n = 2; n <= 9999; n++) {
        const key = suffixProjectKey(base ?? 'P', n);
        if (!taken.has(key)) {
            return key;
        }
    }
    return null;
}
