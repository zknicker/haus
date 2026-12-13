import {
    createContext,
    type PropsWithChildren,
    startTransition,
    useContext,
    useEffect,
    useLayoutEffect,
    useMemo,
    useState,
} from 'react';
import { getColorTheme, useColorThemeSync } from '../hooks/shell/use-color-theme.ts';
import { getCustomThemes, useCustomThemesSync } from '../hooks/shell/use-custom-themes.ts';
import { stampStoredTextSize, useTextSize } from '../hooks/shell/use-text-size.ts';
import { useThemeAppIcon } from '../hooks/shell/use-theme-app-icon.ts';
import { usePresetBackgroundsSync } from '../hooks/shell/use-theme-background.ts';
import {
    installCustomThemeStyles,
    resolveColorTheme,
    stampAppearance,
} from '../lib/appearance-root.ts';
import type { ColorTheme } from '../lib/color-theme.ts';
import { colorThemeDefinition } from '../lib/color-themes.ts';
import { getDesktopBridge } from '../lib/desktop-bridge.ts';

export type ThemePreference = 'dark' | 'light' | 'system';
export type ResolvedTheme = Exclude<ThemePreference, 'system'>;

interface ThemeContextValue {
    forcedTheme: ResolvedTheme | null;
    resolvedTheme: ResolvedTheme;
    setTheme: (theme: ThemePreference) => void;
    theme: ThemePreference;
}

const storageKey = 'the-haus-theme';
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: PropsWithChildren) {
    const [theme, setThemeState] = useState<ThemePreference>(() => getStoredTheme());
    const [systemTheme, setSystemTheme] = useState<ResolvedTheme>(() => getSystemTheme());
    const colorTheme = useColorThemeSync();
    useCustomThemesSync();
    usePresetBackgroundsSync();
    useTextSize();
    useThemeAppIcon();
    const forcedTheme = colorThemeDefinition(colorTheme).forcedMode;
    const resolvedTheme = resolveTheme(theme, colorTheme, systemTheme);

    useEffect(() => {
        const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
        const handleChange = () => setSystemTheme(getSystemTheme());
        mediaQuery.addEventListener('change', handleChange);
        return () => mediaQuery.removeEventListener('change', handleChange);
    }, []);

    useLayoutEffect(() => {
        stampAppearance(document.documentElement, resolvedTheme, colorTheme);
    }, [colorTheme, resolvedTheme]);

    useEffect(() => {
        window.localStorage.setItem(storageKey, theme);
    }, [theme]);

    useEffect(() => {
        const nativeTheme = forcedTheme ?? (theme === 'system' ? null : theme);
        void getDesktopBridge()?.setTheme(nativeTheme);
    }, [forcedTheme, theme]);

    const value = useMemo<ThemeContextValue>(
        () => ({
            forcedTheme,
            resolvedTheme,
            setTheme: (nextTheme) => {
                startTransition(() => {
                    setThemeState(nextTheme);
                });
            },
            theme,
        }),
        [forcedTheme, resolvedTheme, theme]
    );

    return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
    const context = useContext(ThemeContext);

    if (!context) {
        throw new Error('useTheme must be used within ThemeProvider.');
    }

    return context;
}

export function useResolvedThemeOptional() {
    return useContext(ThemeContext)?.resolvedTheme ?? 'dark';
}

export function stampStoredAppearance() {
    stampStoredTextSize();
    const themes = getCustomThemes();
    const colorTheme = resolveColorTheme(getColorTheme(), themes);
    installCustomThemeStyles(document, themes);
    stampAppearance(
        document.documentElement,
        resolveTheme(getStoredTheme(), colorTheme, getSystemTheme()),
        colorTheme
    );
}

export function resolveTheme(
    preference: ThemePreference,
    colorTheme: ColorTheme,
    systemTheme: ResolvedTheme
) {
    return (
        colorThemeDefinition(colorTheme).forcedMode ??
        (preference === 'system' ? systemTheme : preference)
    );
}

function getSystemTheme() {
    if (typeof window === 'undefined') {
        return 'dark' satisfies ResolvedTheme;
    }

    return (
        window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    ) satisfies ResolvedTheme;
}

function getStoredTheme() {
    if (typeof window === 'undefined') {
        return 'system' satisfies ThemePreference;
    }

    const value = window.localStorage.getItem(storageKey);

    if (value === 'dark' || value === 'light' || value === 'system') {
        return value;
    }

    return 'system' satisfies ThemePreference;
}
