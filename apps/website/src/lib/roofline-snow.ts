const rooflineSnowIds = ['puffy', 'soft', 'icicles'] as const;

export type RooflineSnow = (typeof rooflineSnowIds)[number];

export const defaultRooflineSnow: RooflineSnow = 'puffy';

export const rooflineSnowStorageKey = 'haus.roofline-snow';

export const rooflineSnows: readonly { readonly id: RooflineSnow; readonly label: string }[] = [
    { id: 'puffy', label: 'Puffy' },
    { id: 'soft', label: 'Soft' },
    { id: 'icicles', label: 'Icicles' },
];

export function parseRooflineSnow(value: unknown): RooflineSnow | null {
    return rooflineSnowIds.find((id) => id === value) ?? null;
}

export function readStoredRooflineSnow(storage: Pick<Storage, 'getItem'> | null): RooflineSnow {
    try {
        return parseRooflineSnow(storage?.getItem(rooflineSnowStorageKey)) ?? defaultRooflineSnow;
    } catch {
        return defaultRooflineSnow;
    }
}

export function writeStoredRooflineSnow(
    storage: Pick<Storage, 'setItem'> | null,
    snow: RooflineSnow
) {
    try {
        storage?.setItem(rooflineSnowStorageKey, snow);
    } catch {}
}
