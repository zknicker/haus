import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const themeCss = collapse(readFileSync(join(import.meta.dir, 'default-theme.css'), 'utf8'));
const shellCss = collapse(
    readFileSync(join(import.meta.dir, '../features/shell/shell.css'), 'utf8')
);

describe('stock text steps', () => {
    test('every step is Tailwind’s, sm tuned to 13px chrome and base to 14px reading, all scaled by Text size', () => {
        expect(themeCss).toContain('--text-scale: 1;');
        expect(themeCss).not.toContain('--text-ui');
        for (const [step, rem] of [
            ['xs', '0.75rem'],
            ['sm', '0.8125rem'],
            ['base', '0.875rem'],
            ['lg', '1.125rem'],
            ['xl', '1.25rem'],
            ['2xl', '1.5rem'],
            ['3xl', '1.875rem'],
            ['4xl', '2.25rem'],
        ] as const) {
            expect(themeCss).toContain(`--text-${step}: calc(${rem} * var(--text-scale));`);
        }
        expect(themeCss).toContain('--text-base--line-height: 1.5;');
    });

    test('messages and composers write at the reading step', () => {
        expect(themeCss).toContain(
            '.chat-message__content { font-size: var(--text-base); line-height: var(--text-base--line-height); }'
        );
        expect(themeCss).toContain(
            '.prompt-input :is(.prompt-input__textarea, .prompt-input__token-input) { font-size: var(--text-base); line-height: var(--text-base--line-height); }'
        );
    });

    test('chat bubbles draw the reading step, and the capsule radius derives from it', () => {
        expect(themeCss).toContain('--transcript-bubble-text: var(--text-base);');
        expect(themeCss).toContain('--transcript-bubble-leading: var(--text-base--line-height);');
        expect(themeCss).toContain(
            '--transcript-bubble-radius: calc( var(--transcript-bubble-padding-block) + var(--transcript-bubble-line-height) / 2 );'
        );
    });

    test('no literal rem or px font size sneaks past the scale', () => {
        expect(themeCss).not.toMatch(/font-size: \d*\.?\d+(rem|px);/u);
    });

    test('every non-default Text size step scales 13px chrome to its own px', () => {
        for (const [id, px] of [
            ['small', 12],
            ['large', 14],
            ['larger', 15],
        ] as const) {
            expect(themeCss).toContain(
                `:root[data-text-size="${id}"] { --text-scale: calc(${px} / 13); }`
            );
        }
    });
});

describe('one chrome glyph', () => {
    test('the band and sidebar share the 18px glyph size, the rail keeps 20px', () => {
        expect(themeCss).toContain('--chrome-glyph-size: 18px;');
        expect(themeCss).toContain('--chrome-glyph-ink: var(--muted);');
        expect(themeCss).toContain('--shell-rail-glyph-size: 20px;');
        expect(shellCss).toContain(
            'width: var(--app-shell-band-icon-size, var(--chrome-glyph-size));'
        );
        expect(shellCss).toContain('--button-fg: var(--chrome-glyph-ink);');
        expect(themeCss).toContain(
            '.capy-sidebar-header .button.button--icon-only svg:not([data-slot="spinner"] svg) { width: var(--chrome-glyph-size);'
        );
    });

    test('Back and Forward keep their own glyph and sit as one tight pair', () => {
        expect(themeCss).toContain('--shell-history-glyph-size: 16px;');
        expect(themeCss).toContain('--shell-history-gap: 2px;');
        expect(themeCss).toContain(
            '.shell-window-band .app-shell-band .shell-history { --app-shell-band-icon-size: var(--shell-history-glyph-size); gap: var(--shell-history-gap); }'
        );
        expect(shellCss).toContain(
            ".button.button--icon-only:not(.shell-history *, .workspace-tab *, [data-header-action='add'])"
        );
    });

    test('every search field in chrome is the Search pill’s height', () => {
        expect(themeCss).toContain('--chrome-field-height: calc(var(--spacing) * 8);');
        expect(themeCss).toContain(
            ':is(.app-shell-band, [data-slot="sidebar"]) .search-field__group { min-height: 0; height: var(--chrome-field-height); }'
        );
        expect(themeCss).toMatch(
            /\.button\.capy-sidebar-search \{[^}]*height: var\(--chrome-field-height\);/u
        );
    });
});

function collapse(css: string) {
    return css.replace(/\s+/gu, ' ');
}
