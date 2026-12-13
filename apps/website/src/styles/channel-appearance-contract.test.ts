import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const themeCss = readFileSync(join(import.meta.dir, 'default-theme.css'), 'utf8');

function ruleBlock(selectorAnchor: string) {
    const start = themeCss.indexOf(selectorAnchor);
    expect(start).toBeGreaterThan(-1);
    const open = themeCss.indexOf('{', start);
    return themeCss.slice(open, themeCss.indexOf('}', open)).replace(/\s+/gu, ' ');
}

describe('channel appearance contract', () => {
    const lightBox = ruleBlock('\n    .channel-icon-box {');
    const darkBox = ruleBlock('.haus-hover-card .channel-icon-box');
    const lightSidebarBox = ruleBlock("[data-theme='light'] .channel-icon-box--sidebar");

    test('the mark resolves the configured palette per theme', () => {
        expect(lightBox).toMatch(/var\( ?--channel-color-bg-light,/u);
        expect(lightBox).toMatch(/var\( ?--channel-color-light,/u);
        expect(darkBox).toMatch(/var\( ?--channel-color-bg-dark,/u);
        expect(darkBox).toMatch(/var\( ?--channel-color-dark,/u);
    });

    test('the dark branch also serves the always-dark reference preview', () => {
        const darkSelectors = themeCss.slice(
            themeCss.indexOf("[data-theme='dark'] .channel-icon-box"),
            themeCss.indexOf('.haus-hover-card .channel-icon-box')
        );
        expect(darkSelectors).toContain('.dark .channel-icon-box');
    });

    test('the colorless default is a translucent foreground wash, never an opaque ground fill', () => {
        for (const block of [lightBox, darkBox]) {
            expect(block).toMatch(/color-mix\(in srgb, var\(--foreground\) \d+%, transparent\)/);
            expect(block).not.toContain('var(--default');
            expect(block).not.toContain('var(--muted');
        }

        expect(lightBox).toContain('var(--foreground) 16%');
        expect(lightBox).toContain('var(--foreground) 86%');
        expect(darkBox).toContain('var(--foreground) 18%');
        expect(darkBox).toContain('var(--foreground) 90%');
    });

    test('the colorless label falls back to foreground ink, not muted', () => {
        const lightLabel = ruleBlock('\n    .chip.reference-chip--channel {');
        const darkLabel = ruleBlock('.dark .chip.reference-chip--channel');
        expect(lightLabel).toContain('var(--channel-color-light, var(--foreground))');
        expect(darkLabel).toContain('var(--channel-color-dark, var(--foreground))');
    });

    test('the larger sidebar mark uses a quieter fill only in the light theme', () => {
        expect(lightSidebarBox).toMatch(/var\( ?--channel-color-bg-sidebar-light,/u);
        expect(lightSidebarBox).toContain('var(--foreground) 14%');
        expect(themeCss).not.toContain('--channel-color-bg-sidebar-dark');
    });

    test('hover moves a reference away from its ground in both themes', () => {
        const lightHover = ruleBlock('\n    .reference-chip-trigger:hover .chip.reference-chip,');
        const darkHover = ruleBlock('.dark .reference-chip-trigger:hover .chip.reference-chip');
        const brightness = (block: string) => {
            const match = block.match(/brightness\(([\d.]+)\)/);
            expect(match).not.toBeNull();
            return Number(match?.[1]);
        };
        expect(brightness(lightHover)).toBeLessThan(1);
        expect(brightness(darkHover)).toBeGreaterThan(1);
    });

    test('the icon catalog previews the configured palette per theme', () => {
        const lightSwatch = ruleBlock('\n    .channel-icon-swatches {');
        const darkSwatch = ruleBlock('.dark .channel-icon-swatches');
        expect(lightSwatch).toMatch(/--channel-swatch: var\( ?--channel-color-light,/u);
        expect(darkSwatch).toMatch(/--channel-swatch: var\( ?--channel-color-dark,/u);
    });

    test('a colorless catalog glyph is muted ink, never the full foreground', () => {
        const lightSwatch = ruleBlock('\n    .channel-icon-swatches {');
        expect(lightSwatch).toMatch(
            /--channel-swatch: var\( ?--channel-color-light, color-mix\(in srgb, var\(--foreground\) \d+%, transparent\) ?\)/u
        );
        expect(lightSwatch).toContain(
            '--channel-swatch-strong: var(--channel-color-light, var(--foreground))'
        );
    });
});
