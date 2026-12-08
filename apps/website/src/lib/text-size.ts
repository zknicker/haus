const textSizeIds = ['small', 'default', 'large', 'larger'] as const;

export type TextSize = (typeof textSizeIds)[number];

export const defaultTextSize: TextSize = 'default';

export const textSizeStorageKey = 'haus.text-size';

export const textSizes = [
    { id: 'small', label: 'Small', px: 12 },
    { id: 'default', label: 'Default', px: 13 },
    { id: 'large', label: 'Large', px: 14 },
    { id: 'larger', label: 'Larger', px: 15 },
] as const satisfies readonly { id: TextSize; label: string; px: number }[];

export function parseTextSize(value: unknown) {
    return textSizeIds.find((id) => id === value) ?? null;
}

export function readStoredTextSize(storage: Pick<Storage, 'getItem'> | null) {
    try {
        return parseTextSize(storage?.getItem(textSizeStorageKey)) ?? defaultTextSize;
    } catch {
        return defaultTextSize;
    }
}

export function writeStoredTextSize(storage: Pick<Storage, 'setItem'> | null, size: TextSize) {
    try {
        storage?.setItem(textSizeStorageKey, size);
    } catch {
        return;
    }
}

export function stampTextSize(root: HTMLElement, size: TextSize) {
    if (size === defaultTextSize) {
        delete root.dataset.textSize;
        return;
    }
    root.dataset.textSize = size;
}
