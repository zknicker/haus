const presetThemeIds = [
    'default',
    'contrast',
    'oled',
    'charcoal',
    'catppuccin',
    'gruvbox',
    'everforest',
    'nord',
    'one',
    'mauve',
    'halloween',
    'christmas-eve',
    'christmas-morning',
] as const;

export type PresetTheme = (typeof presetThemeIds)[number];

export type CustomThemeId = `custom-${string}`;

export type ColorTheme = PresetTheme | CustomThemeId;

export const defaultColorTheme: ColorTheme = 'default';

export const colorThemeStorageKey = 'haus.color-theme';

const customThemeIdPattern = /^custom-[a-z0-9]{1,32}$/u;

export function parseColorTheme(value: unknown) {
    return parsePresetTheme(value) ?? parseCustomThemeId(value);
}

export function parsePresetTheme(value: unknown) {
    return presetThemeIds.find((id) => id === value) ?? null;
}

export function parseCustomThemeId(value: unknown) {
    return (
        typeof value === 'string' && customThemeIdPattern.test(value)
            ? (value as CustomThemeId)
            : null
    ) satisfies CustomThemeId | null;
}

export function isCustomTheme(theme: ColorTheme): theme is CustomThemeId {
    return parseCustomThemeId(theme) !== null;
}

export function readStoredColorTheme(storage: Pick<Storage, 'getItem'> | null) {
    try {
        return parseColorTheme(storage?.getItem(colorThemeStorageKey)) ?? defaultColorTheme;
    } catch {
        return defaultColorTheme;
    }
}

export function writeStoredColorTheme(storage: Pick<Storage, 'setItem'> | null, theme: ColorTheme) {
    try {
        storage?.setItem(colorThemeStorageKey, theme);
    } catch {
        return;
    }
}
