import { reactionEmojiCatalog } from '../../apps/website/src/features/chats/reactions/reaction-emoji-catalog.ts';
import { collectCascade, type Scheme } from './css-cascade.ts';
import { TOKEN_SOURCES } from './generate-ios-tokens.ts';
import { shellIcons } from './haus-shell-icons.ts';
import { resolveExpression, resolveVariable } from './resolve-token.ts';

const inks = {
    Base: 'background',
    Rail: 'sidebar-surface',
    Surface: 'surface',
    Workspace: 'shell-card',
    Agent_Bubble: 'surface-secondary',
    Peer_Bubble: 'default',
    Decision_Option: 'surface-tertiary',
    Raised: 'default',
    Line: 'border',
    Text: 'foreground',
    Muted: 'muted',
    Accent: 'accent',
    Soft: 'accent-soft',
    On_Accent: 'accent-foreground',
    Success: 'success',
    Danger: 'danger',
    Warning: 'warning',
    Focus: 'focus',
    Outline: 'button-outline-edge',
    Field_Border: 'field-border',
    Composer_Focus: 'field-border',
    Segment: 'segment',
    Secondary: 'surface-secondary',
    Danger_Text: 'danger-soft-foreground',
    Danger_Wash: 'danger-soft',
    Success_Text: 'success-soft-foreground',
    Success_Wash: 'success-soft',
    Warning_Text: 'warning-soft-foreground',
    Warning_Wash: 'warning-soft',
    Accent_Text: 'accent-soft-foreground',
    On_Danger: 'danger-foreground',
    Disabled_Accent: 'accent',
    Disabled_On_Accent: 'accent-foreground',
    Disabled_Danger: 'danger',
    Overlay: 'overlay',
    Tooltip: 'tooltip',
    Tooltip_Text: 'tooltip-foreground',
    Default_Hover: 'default-hover',
    Accent_Hover: 'accent-hover',
    Danger_Hover: 'danger-hover',
    Danger_Wash_Hover: 'danger-soft-hover',
    Switch_Thumb: 'white',
    Switch_Hover: 'foreground',
    Chart_1: 'chart-1',
    Chart_2: 'chart-2',
    Chart_5: 'chart-5',
    Reaction_Diecut: 'reaction-diecut',
    Reaction_Puff: 'reaction-puff',
    Reaction_Speck: 'reaction-speck',
    Band: 'shell-band-canvas',
    Card_Edge: 'shell-card-border',
    Divider: 'shell-band-divider',
    Active_Tab: 'shell-tab-active-background',
    Tab_Edge: 'shell-tab-active-border',
    Inactive_Tab: 'shell-tab-foreground-muted',
};

const metrics = {
    SPACE: 'spacing',
    COMPACT_SPACE: 'spacing-compact',
    CHROME_FIELD: 'chrome-field-height',
    SIDEBAR_HEADER: 'shell-sidebar-header-height',
    RADIUS: 'radius',
    BUTTON_RADIUS: 'button-radius',
    BUTTON_SM: 'button-height-sm',
    BUTTON_MD: 'button-height-md',
    BUBBLE_RADIUS: 'transcript-bubble-radius',
    AVATAR_GAP: 'transcript-avatar-gap',
    AVATAR: 'transcript-avatar-size',
    BUBBLE_X: 'transcript-bubble-padding-inline',
    BUBBLE_Y: 'transcript-bubble-padding-block',
    MEDIA_WIDTH: 'chat-media-tile-width',
    MEDIA_HEIGHT: 'chat-media-tile-height',
    BAND_HEIGHT: 'app-shell-top-band-height',
    RAIL_WIDTH: 'shell-rail-width',
    RAIL_ITEM: 'shell-rail-item-size',
    RAIL_GAP: 'shell-rail-item-gap',
    CARD_GUTTER: 'shell-card-gutter',
    LIGHTS_WIDTH: 'app-shell-traffic-lights-width',
    TAB_HEIGHT: 'shell-tab-height',
    TAB_WIDTH: 'shell-tab-width',
    TAB_RADIUS: 'shell-tab-radius',
    SHELL_RADIUS: 'shell-card-radius',
    TAB_GAP: 'shell-tab-gap',
    TAB_MARK: 'shell-tab-mark-size',
    TAB_GUTTER: 'shell-tab-content-gap',
    TAB_CLOSE: 'shell-tab-close-size',
    TAB_GLYPH: 'shell-tab-close-glyph',
};
const header =
    '// Generated from Haus desktop CSS with bun scripts/agent-html-tokens/generate-haus-kit.ts';
const root = new URL('../../packages/haus-kit/', import.meta.url);

function values(scheme: Scheme) {
    const cascade = collectCascade(
        TOKEN_SOURCES,
        scheme,
        '@supports (corner-shape: superellipse(1.5))'
    );
    const resolve = (key: string) => resolveVariable(cascade, `--${key}`);
    const length = (key: string) => {
        const value = resolve(key);
        const match = /^([\d.]+)(rem|px)$/.exec(value);
        if (!match) {
            throw new Error(`Unexpected length for ${key} (${value})`);
        }
        return Number(match[1]) * (match[2] === 'rem' ? 16 : 1);
    };
    const opacity = Number(resolve('disabled-opacity')) * 100;
    const palette = Object.entries(inks).map(([ink, token]) => {
        const key = ink === 'Decision_Option' && scheme === 'light' ? 'surface' : token;
        let hex = ink === 'Switch_Thumb' ? '#ffffff' : resolve(key);
        if (ink === 'Peer_Bubble') {
            hex = resolveExpression(
                cascade,
                ink,
                'color-mix(in oklab, var(--accent) var(--transcript-peer-tint), var(--default))'
            );
        } else if (ink === 'Composer_Focus') {
            hex = resolveExpression(
                cascade,
                ink,
                'color-mix(in oklab, var(--field-border, var(--border)), var(--foreground) var(--composer-focus-ink))'
            );
        } else if (ink === 'Switch_Hover') {
            hex = resolveExpression(
                cascade,
                ink,
                'color-mix(in oklab, var(--foreground) 86%, var(--background))'
            );
        } else if (ink.startsWith('Disabled_')) {
            hex = resolveExpression(
                cascade,
                ink,
                `color-mix(in srgb, var(--${key}) ${opacity}%, transparent)`
            );
        } else if (ink === 'Agent_Bubble' && scheme === 'dark') {
            hex = resolveExpression(
                cascade,
                ink,
                'color-mix(in oklab, var(--foreground) var(--transcript-agent-bubble-lift), var(--shell-card))'
            );
        }
        if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) {
            throw new Error(`Unexpected color for ${key} (${hex})`);
        }
        return `        0x${hex.slice(1).padEnd(8, 'f')}, // --${key}`;
    });
    return { length, palette: palette.join('\n') };
}

const dark = values('dark');
const light = values('light');
const fonts = ['base', 'xs', 'sm', '2xl', 'lg', 'xl', 'sm', 'sm', 'xs', 'sm', 'sm'];
const sizes = fonts.map((step) => dark.length(`text-${step}`));
const lengths = Object.entries(metrics).map(
    ([constant, name]) => `${constant} :: ${dark.length(name)}`
);
const sources = {
    'Sources/HausKit/shell-icons.swift': `${header}\n${await shellIcons()}`,
    'ui/reaction-catalog.odin': `// Generated from the Haus emoji catalog with bun scripts/agent-html-tokens/generate-haus-kit.ts
package ui

Reaction :: struct { emoji, name, action: cstring }
reactions := [?]Reaction{
${reactionEmojiCatalog.map(({ emoji, name }) => `    {"${emoji}", "${name.charAt(0).toUpperCase()}${name.slice(1)}", "React with ${emoji}"},`).join('\n')}
}
`,
    'ui/theme.odin': `${header}
package ui

Ink :: enum i32 {
    ${Object.keys(inks).join(',\n    ')},
}

${lengths.join('\n')}
`,
    'Sources/HausKit/theme.swift': `${header}
import Foundation

public enum KitMetrics {
    public static let spacing: CGFloat = ${dark.length(metrics.SPACE)}
    public static let radius: CGFloat = ${dark.length(metrics.RADIUS)}
    public static let smallButton: CGFloat = ${dark.length(metrics.BUTTON_SM)}
    public static let bodySize: CGFloat = ${sizes[0]}
    public static let mediaWidth: CGFloat = ${dark.length(metrics.MEDIA_WIDTH)}
    public static let mediaHeight: CGFloat = ${dark.length(metrics.MEDIA_HEIGHT)}
    public static let mediaGap: CGFloat = ${dark.length(metrics.SPACE) * 2}
    public static let bubbleX: CGFloat = ${dark.length(metrics.BUBBLE_X)}
    public static let bubbleY: CGFloat = ${dark.length(metrics.BUBBLE_Y)}
    public static let bubbleRadius: CGFloat = ${dark.length(metrics.BUBBLE_RADIUS)}
}

public enum Theme {
    public enum Ink: Int {
        case ${Object.keys(inks)
            .map((name) => name.toLowerCase())
            .join(', ')}
    }
    static let dark: [UInt32] = [
${dark.palette}
    ]
    static let light: [UInt32] = [
${light.palette}
    ]
    static let sizes: [CGFloat] = [${sizes.join(', ')}]
}
`,
};

for (const [path, content] of Object.entries(sources)) {
    const file = Bun.file(new URL(path, root));
    if (Bun.argv.includes('--check')) {
        if ((await file.text()) !== content) {
            throw new Error(
                `Regenerate ${path} with bun scripts/agent-html-tokens/generate-haus-kit.ts`
            );
        }
    } else {
        await Bun.write(file, content);
    }
}
