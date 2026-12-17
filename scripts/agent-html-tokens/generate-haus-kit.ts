import { reactionEmojiCatalog } from '../../apps/website/src/features/chats/reactions/reaction-emoji-catalog.ts';
import { collectCascade, type Scheme } from './css-cascade.ts';
import { TOKEN_SOURCES } from './generate-ios-tokens.ts';
import { resolveExpression, resolveVariable } from './resolve-token.ts';

const inks = {
    Base: 'background',
    Rail: 'sidebar-surface',
    Surface: 'surface',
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
    Disabled_Danger: 'danger',
};

const metrics = {
    SPACE: 'spacing',
    RADIUS: 'radius',
    BUTTON_RADIUS: 'button-radius',
    BUTTON_SM: 'button-height-sm',
    BUTTON_MD: 'button-height-md',
    BUBBLE_RADIUS: 'transcript-bubble-radius',
    AVATAR_GAP: 'transcript-avatar-gap',
    AVATAR: 'transcript-avatar-size',
    BUBBLE_X: 'transcript-bubble-padding-inline',
    BUBBLE_Y: 'transcript-bubble-padding-block',
};
const header =
    '// Generated from Haus desktop CSS with bun scripts/agent-html-tokens/generate-haus-kit.ts';
const root = new URL('../../packages/haus-kit/', import.meta.url);

function values(scheme: Scheme) {
    const cascade = collectCascade(TOKEN_SOURCES, scheme);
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
    const palette = Object.entries(inks).map(([ink, key]) => {
        const hex = ink.startsWith('Disabled_')
            ? resolveExpression(
                  cascade,
                  ink,
                  `color-mix(in srgb, var(--${key}) ${opacity}%, transparent)`
              )
            : resolve(key);
        if (!/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) {
            throw new Error(`Unexpected color for ${key} (${hex})`);
        }
        return `        0x${hex.slice(1).padEnd(8, 'f')}, // --${key}`;
    });
    return { length, palette: palette.join('\n') };
}

const dark = values('dark');
const light = values('light');
const fonts = ['base', 'xs', 'sm', '2xl', 'lg', 'xl', 'sm', 'sm', 'xs'];
const sizes = fonts.map((step) => dark.length(`text-${step}`));
const lengths = Object.entries(metrics).map(
    ([constant, name]) => `${constant} :: ${dark.length(name)}`
);
const sources = {
    'ui/reaction-catalog.odin': `// Generated from the Haus emoji catalog with bun scripts/agent-html-tokens/generate-haus-kit.ts
package ui

Reaction :: struct { emoji, name: cstring }
reactions := [?]Reaction{
${reactionEmojiCatalog.map(({ emoji, name }) => `    {"${emoji}", "${name.charAt(0).toUpperCase()}${name.slice(1)}"},`).join('\n')}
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
    public static let bodySize: CGFloat = ${sizes[0]}
    public static let bubbleX: CGFloat = ${dark.length(metrics.BUBBLE_X)}
    public static let bubbleY: CGFloat = ${dark.length(metrics.BUBBLE_Y)}
    public static let bubbleRadius: CGFloat = ${dark.length(metrics.BUBBLE_RADIUS)}
}

enum Theme {
    enum Ink: Int {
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
