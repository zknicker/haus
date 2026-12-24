import { type ColorTheme, isCustomTheme, type PresetTheme } from './color-theme.ts';
import type { BackgroundSource } from './home-background.ts';

export interface ColorThemeDefinition {
    readonly appIcon: AppIcon;
    readonly background: BackgroundSource;
    readonly forcedMode: 'dark' | 'light' | null;
    readonly greetings: GreetingSet | null;
    readonly ground: 'haus' | 'palette';
    readonly id: PresetTheme;
    readonly label: string;
    readonly mascot: 'ghost' | 'pumpkin' | 'santa';
    readonly scene: 'none' | 'moonlit-sky' | 'snowy-roofline';
}

export type AppIcon = 'ghost' | 'pumpkin' | 'santa';

export type DayPart = 'morning' | 'afternoon' | 'evening';

export type GreetingSet = Readonly<Record<DayPart, readonly [string, ...string[]]>>;

const innkeeperGreetings: GreetingSet = {
    afternoon: [
        'Pull up a chair, {name}',
        "The cider's warm, {name}",
        'Welcome back, {name}. Stay a while',
        'Mind the tinsel, {name}',
    ],
    evening: [
        "Good evening, {name}. The fire's going",
        'Cocoa, {name}? The marshmallows are in',
        'The lights are on, {name}',
        "Settle in, {name}. It's a long night",
    ],
    morning: [
        "Morning, {name}. The kettle's on",
        'Come in out of the cold, {name}',
        'It snowed all night, {name}',
        'Boots by the door, {name}',
    ],
};

const colorThemeDefinitions: Readonly<Record<PresetTheme, ColorThemeDefinition>> = {
    default: plainTheme('default', 'Haus', 'haus', 'none'),
    contrast: plainTheme('contrast', 'Contrast', 'haus', 'none'),
    oled: plainTheme('oled', 'OLED', 'haus', 'none'),
    charcoal: plainTheme('charcoal', 'Charcoal', 'haus', 'none'),
    catppuccin: plainTheme('catppuccin', 'Catppuccin', 'palette', 'aurora'),
    gruvbox: plainTheme('gruvbox', 'Gruvbox', 'palette', 'dots'),
    everforest: plainTheme('everforest', 'Everforest', 'palette', 'contours'),
    nord: plainTheme('nord', 'Nord', 'palette', 'horizon'),
    one: plainTheme('one', 'One', 'palette', 'dots'),
    mauve: plainTheme('mauve', 'Mauve', 'palette', 'aurora'),
    halloween: {
        appIcon: 'pumpkin',
        background: 'ghosts',
        forcedMode: 'dark',
        ground: 'haus',
        greetings: {
            afternoon: [
                "Ah, {name}. We've been expecting you",
                'Do come in, {name}',
                'The shadows grow long, {name}',
                'Welcome back, {name}. No one ever really leaves',
            ],
            evening: [
                'Good evening, dear mortal',
                "We've been dying to see you, {name}",
                'The witching hour draws near, {name}',
                'Mind the cobwebs, {name}',
            ],
            morning: [
                'Good morning, foolish mortal',
                'Up with the restless spirits, I see',
                'Something stirred while you slept, {name}',
                'The Haus has been expecting you',
            ],
        },
        id: 'halloween',
        label: 'Halloween',
        mascot: 'pumpkin',
        scene: 'moonlit-sky',
    },
    'christmas-eve': {
        appIcon: 'santa',
        background: 'horizon',
        forcedMode: 'dark',
        greetings: innkeeperGreetings,
        ground: 'haus',
        id: 'christmas-eve',
        label: 'Christmas Eve',
        mascot: 'santa',
        scene: 'snowy-roofline',
    },
    'christmas-morning': {
        appIcon: 'santa',
        background: 'horizon',
        forcedMode: 'light',
        greetings: innkeeperGreetings,
        ground: 'haus',
        id: 'christmas-morning',
        label: 'Christmas Morning',
        mascot: 'santa',
        scene: 'snowy-roofline',
    },
};

export const colorThemes: readonly ColorThemeDefinition[] = Object.values(colorThemeDefinitions);

const customThemeDefinition: ColorThemeDefinition = {
    ...colorThemeDefinitions.default,
    background: 'none',
    ground: 'palette',
};

export function colorThemeDefinition(theme: ColorTheme) {
    return (
        isCustomTheme(theme) ? customThemeDefinition : colorThemeDefinitions[theme]
    ) satisfies ColorThemeDefinition;
}

function plainTheme(
    id: PresetTheme,
    label: string,
    ground: ColorThemeDefinition['ground'],
    background: BackgroundSource
) {
    return {
        appIcon: 'ghost',
        background,
        forcedMode: null,
        greetings: null,
        ground,
        id,
        label,
        mascot: 'ghost',
        scene: 'none',
    } as const satisfies ColorThemeDefinition;
}
