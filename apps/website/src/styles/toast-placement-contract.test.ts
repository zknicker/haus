import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const stylesDir = import.meta.dir;
const themeCss = readFileSync(join(stylesDir, 'default-theme.css'), 'utf8');
const mainTsx = readFileSync(join(stylesDir, '../main.tsx'), 'utf8');
const toastProvider = /<Toast\.Provider[^/]*\/>/u.exec(mainTsx)?.[0] ?? '';

describe('toast placement contract', () => {
    test('the region is top-anchored, never over a column footer', () => {
        expect(toastProvider).toContain('placement="top end"');
        expect(toastProvider).not.toContain('bottom');
    });

    test('every top placement clears the shell band', () => {
        const start = themeCss.indexOf('.toast-region--top-start');
        expect(start).toBeGreaterThan(-1);
        const block = themeCss.slice(start, themeCss.indexOf('}', start)).replace(/\s+/gu, ' ');

        expect(block).toContain('.toast-region--top,');
        expect(block).toContain('.toast-region--top-end');
        expect(block).toMatch(/top: calc\(var\(--app-shell-band-height\) \+ /u);
    });

    test('toasts are narrower than HeroUI’s default', () => {
        const width = /width=\{(\d+)\}/u.exec(toastProvider)?.[1];
        expect(width).toBeDefined();
        expect(Number(width)).toBeLessThan(460);
    });
});
