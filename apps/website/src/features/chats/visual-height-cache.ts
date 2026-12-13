export type VisualHeightStorage = Pick<Storage, 'getItem' | 'setItem'>;

export interface VisualHeightCache {
    flush: () => void;
    read: (identity: string, width: number | null) => number | null;
    record: (identity: string, width: number, height: number) => void;
}

export const visualHeightStorageKey = 'haus.visualHeights.v1';

const widthBucketPx = 16;

export function createVisualHeightCache({
    capacity = 200,
    persistDelayMs = 500,
    storage,
    widthsPerVisual = 4,
}: {
    capacity?: number;
    persistDelayMs?: number;
    storage: () => VisualHeightStorage | null;
    widthsPerVisual?: number;
}) {
    let visuals: Map<string, WidthHeight[]> | null = null;
    let persistTimer: ReturnType<typeof setTimeout> | null = null;

    function entries() {
        visuals ??= load(storage(), capacity, widthsPerVisual);
        return visuals;
    }

    function persist() {
        if (persistTimer !== null) {
            clearTimeout(persistTimer);
            persistTimer = null;
        }
        try {
            storage()?.setItem(visualHeightStorageKey, JSON.stringify([...entries()]));
        } catch {
            return;
        }
    }

    function schedulePersist() {
        if (persistTimer === null) {
            persistTimer = setTimeout(persist, persistDelayMs);
        }
    }

    return {
        flush: persist,
        read(identity, width) {
            const map = entries();
            const sizes = map.get(identity);
            if (!sizes?.length) {
                return null;
            }
            map.delete(identity);
            map.set(identity, sizes);
            if (width === null || width <= 0) {
                return sizes.at(-1)?.[1] ?? null;
            }
            const bucket = widthBucket(width);
            let best = sizes[0];
            for (const size of sizes) {
                if (Math.abs(size[0] - bucket) < Math.abs(best[0] - bucket)) {
                    best = size;
                }
            }
            return best[1];
        },
        record(identity, width, height) {
            if (!(isPositiveFinite(width) && isPositiveFinite(height))) {
                return;
            }
            const bucket = widthBucket(width);
            const rounded = Math.round(height);
            const map = entries();
            const previous = map.get(identity) ?? [];
            if (previous.at(-1)?.[0] === bucket && previous.at(-1)?.[1] === rounded) {
                return;
            }
            const sizes = [
                ...previous.filter(([w]) => w !== bucket),
                [bucket, rounded] as WidthHeight,
            ];
            map.delete(identity);
            map.set(identity, sizes.slice(-widthsPerVisual));
            for (const oldest of map.keys()) {
                if (map.size <= capacity) {
                    break;
                }
                map.delete(oldest);
            }
            schedulePersist();
        },
    } satisfies VisualHeightCache;
}

export function visualIdentity(html: string) {
    return `${cyrb53(html).toString(36)}:${html.length.toString(36)}`;
}

export const visualHeightCache = createVisualHeightCache({ storage: browserStorage });

type WidthHeight = [width: number, height: number];

function browserStorage() {
    try {
        return (
            typeof window === 'undefined' ? null : window.localStorage
        ) satisfies VisualHeightStorage | null;
    } catch {
        return null;
    }
}

function load(store: VisualHeightStorage | null, capacity: number, widthsPerVisual: number) {
    const map = new Map<string, WidthHeight[]>();
    let raw: string | null = null;
    try {
        raw = store?.getItem(visualHeightStorageKey) ?? null;
    } catch {
        return map;
    }
    if (!raw) {
        return map;
    }
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return map;
    }
    if (!Array.isArray(parsed)) {
        return map;
    }
    for (const entry of parsed.slice(-capacity)) {
        if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !Array.isArray(entry[1])) {
            continue;
        }
        const sizes = (entry[1] as unknown[]).filter(isWidthHeight).slice(-widthsPerVisual);
        if (sizes.length) {
            map.set(entry[0], sizes);
        }
    }
    return map;
}

function isWidthHeight(value: unknown): value is WidthHeight {
    return (
        Array.isArray(value) &&
        value.length === 2 &&
        isPositiveFinite(value[0]) &&
        isPositiveFinite(value[1])
    );
}

function isPositiveFinite(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function widthBucket(width: number) {
    return Math.max(widthBucketPx, Math.round(width / widthBucketPx) * widthBucketPx);
}

function cyrb53(value: string) {
    let h1 = 0xde_ad_be_ef;
    let h2 = 0x41_c6_ce_57;
    for (let index = 0; index < value.length; index += 1) {
        const code = value.charCodeAt(index);
        h1 = Math.imul(h1 ^ code, 2_654_435_761);
        h2 = Math.imul(h2 ^ code, 1_597_334_677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2_246_822_507) ^ Math.imul(h2 ^ (h2 >>> 13), 3_266_489_909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2_246_822_507) ^ Math.imul(h1 ^ (h1 >>> 13), 3_266_489_909);
    return 4_294_967_296 * (2_097_151 & h2) + (h1 >>> 0);
}
