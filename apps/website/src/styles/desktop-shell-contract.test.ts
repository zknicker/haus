import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const themeCss = readFileSync(join(import.meta.dir, 'default-theme.css'), 'utf8').replace(
    /\s+/gu,
    ' '
);

function ruleBody(selector: string) {
    const start = themeCss.indexOf(`${selector} {`);
    expect(start).toBeGreaterThan(-1);
    return themeCss.slice(start, themeCss.indexOf('}', start));
}

describe('desktop window shell contract', () => {
    test('the window has one layout: no Canvas variant is styled', () => {
        expect(themeCss).not.toContain('data-shell-variant="canvas"');
    });

    test('the sidebar shares the content ground on the desktop card and on the web', () => {
        expect(themeCss).toContain(
            '[data-shell-variant="band"] .app-shell [data-app-layout] { --background: var(--shell-card); --color-background: var(--background); --sidebar-surface: var(--shell-card);'
        );
        expect(ruleBody(':root:not([data-shell-variant]) .app-shell .sidebar')).toContain(
            '--sidebar-surface: var(--background);'
        );
        expect(themeCss).not.toContain('--shell-band-sidebar');
    });

    test('the band lead spans the rail and the sidebar whether or not the sidebar shows', () => {
        const lead = ruleBody('.shell-window-band__lead');
        expect(lead).toContain('var(--shell-rail-width)');
        expect(lead).toContain('var(--app-sidebar-width, 240px)');
        expect(themeCss).not.toContain('data-sidebar-hidden');
        expect(ruleBody('.shell-window-band__lead > :last-child')).toContain(
            'margin-inline-start: auto;'
        );
    });

    test('rail items are square boxes whose sidebar-row corner is derived from the box, not a pill', () => {
        const item = ruleBody('.button.shell-rail__item');
        expect(item).toContain('width: var(--shell-rail-item-size);');
        expect(item).toContain('height: var(--shell-rail-item-size);');
        expect(item).toContain(
            'border-radius: calc(var(--radius) * 1.5 + (var(--shell-rail-item-size) - 24px) / 2);'
        );
        expect(themeCss).toContain('--shell-rail-item-size: 2.5rem;');
        expect(themeCss).toContain('--shell-rail-glyph-size: 20px;');
        expect(themeCss).toContain('--chrome-glyph-size: 18px;');
    });

    test('the desktop rail spans the window-side gutter, so its items center on the visible canvas column', () => {
        const rail = ruleBody('[data-shell-variant="band"] .app-shell .shell-rail');
        expect(rail).toContain('width: calc(var(--shell-rail-width) + var(--shell-card-gutter));');
        expect(rail).toContain('margin-inline-start: calc(var(--shell-card-gutter) * -1);');
    });

    test('header controls use ghost styling except the add action', () => {
        const slots = ':is(.workspace-tab-row-end, [data-topbar-slot])';
        const controls = ruleBody(
            `${slots} :is(.button, .select__trigger, .toggle-button):where(:not([data-header-action="add"]))`
        );
        expect(controls).toContain('--button-bg: transparent;');
        expect(controls).toContain('--button-fg: var(--foreground);');
        expect(ruleBody(`${slots} .segment`)).toContain('background: transparent;');
        expect(ruleBody(`${slots} .segment__indicator`)).toContain('background: var(--default);');
    });

    test('a desktop page header row is the sidebar header row’s height', () => {
        expect(ruleBody('.page-header')).toContain('height: var(--shell-sidebar-header-height);');
    });
});
