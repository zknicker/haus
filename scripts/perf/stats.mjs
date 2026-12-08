export function stats(values) {
    const sorted = values.filter((v) => typeof v === 'number').sort((a, b) => a - b);
    if (!sorted.length) {
        return null;
    }
    const pick = (p) => sorted[Math.min(sorted.length - 1, Math.ceil(p * sorted.length) - 1)];
    return { max: sorted.at(-1), median: pick(0.5), n: sorted.length, p90: pick(0.9) };
}

export function lastChange(region) {
    const hits = region?.changes.filter((c) => c.sig !== null) ?? [];
    return hits.length ? hits.at(-1).t : null;
}

export function maxOf(values) {
    const numbers = values.filter((v) => typeof v === 'number');
    return numbers.length ? Math.max(...numbers) : null;
}
