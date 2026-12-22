import { expect, test } from 'bun:test';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const themeCss = readFileSync(join(import.meta.dir, 'default-theme.css'), 'utf8');
const themes = join(import.meta.dir, 'themes');
const darkBlock = blockAfter('[data-theme="dark"],\n.dark:not(.hover-card__content) {');

test('dark menus take their ground from the card, one step up', () => {
    expect(darkBlock).toContain(
        '--overlay: color-mix(in oklab, var(--surface) 88%, var(--foreground));'
    );
});

test('no dark theme puts its menus back on its card color', () => {
    const pinned = readdirSync(themes)
        .filter((file) => file.endsWith('.css'))
        .flatMap((file) =>
            readFileSync(join(themes, file), 'utf8')
                .split('}')
                .filter((block) => !block.includes('[data-theme="light"]'))
                .filter((block) => valueOf(block, '--overlay') !== null)
                .filter((block) =>
                    ['var(--surface)', valueOf(block, '--surface')].includes(
                        valueOf(block, '--overlay')
                    )
                )
                .map(() => file)
        );
    expect(pinned).toEqual([]);
});

test('dialogs stand on the card color, so a menu opened in one lifts off it', () => {
    const dialogs = blockAfter('    .modal__dialog,\n    .alert-dialog__dialog,');
    expect(dialogs).toContain('.drawer__dialog');
    expect(dialogs).toContain('.sheet__dialog');
    expect(dialogs).toContain('background-color: var(--surface);');
});

test('a hovered row reads on the lifted ground', () => {
    const panes = blockAfter(
        '    :is([data-theme="dark"], .dark)\n        :is(\n            .bg-overlay,'
    );
    for (const pane of ['.popover', '.dropdown__popover', '.context-menu__popover']) {
        expect(panes).toContain(pane);
    }
    expect(panes).toContain('--default: var(--overlay-fill);');
});

function blockAfter(selector: string) {
    const start = themeCss.indexOf(selector);
    expect(start).toBeGreaterThan(-1);
    return themeCss.slice(start, themeCss.indexOf('}', start));
}

function valueOf(block: string, token: string) {
    return block.match(new RegExp(`^\\s*${token}: ([^;]+);`, 'mu'))?.[1] ?? null;
}
