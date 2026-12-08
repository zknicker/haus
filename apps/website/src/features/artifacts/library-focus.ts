import { artifactPathKey } from '@haus/api';

const handoffs = new Map<string, string>();

export function rememberLibraryItem(folder: string, key: string) {
    handoffs.set(artifactPathKey(folder), key);
}

export function lastLibraryItem(folder: string): string | null {
    return handoffs.get(artifactPathKey(folder)) ?? null;
}
