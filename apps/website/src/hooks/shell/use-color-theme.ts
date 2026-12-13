import * as React from 'react';
import { resolveColorTheme } from '../../lib/appearance-root.ts';
import {
    type ColorTheme,
    colorThemeStorageKey,
    readStoredColorTheme,
    writeStoredColorTheme,
} from '../../lib/color-theme.ts';
import { colorThemeDefinition } from '../../lib/color-themes.ts';
import { useCustomThemes } from './use-custom-themes.ts';

let colorTheme: ColorTheme = readStoredColorTheme(safeLocalStorage());
const listeners = new Set<() => void>();

export function useColorTheme() {
    const selection = React.useSyncExternalStore(subscribe, getColorTheme, getColorTheme);
    return resolveColorTheme(selection, useCustomThemes());
}

export function useColorThemeDefinition() {
    return colorThemeDefinition(useColorTheme());
}

export function useColorThemeSync() {
    React.useEffect(() => {
        const follow = (event: StorageEvent) => {
            if (event.key === colorThemeStorageKey || event.key === null) {
                selectColorTheme(readStoredColorTheme(safeLocalStorage()), null);
            }
        };
        window.addEventListener('storage', follow);
        return () => window.removeEventListener('storage', follow);
    }, []);
    return useColorTheme();
}

export function getColorTheme() {
    return colorTheme;
}

export function selectColorTheme(
    next: ColorTheme,
    storage: Pick<Storage, 'setItem'> | null = safeLocalStorage()
) {
    if (next === colorTheme) {
        return;
    }
    colorTheme = next;
    writeStoredColorTheme(storage, next);
    for (const listener of listeners) {
        listener();
    }
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function safeLocalStorage() {
    try {
        return (
            typeof window === 'undefined' ? null : window.localStorage
        ) satisfies Storage | null;
    } catch {
        return null;
    }
}
