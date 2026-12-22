import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const themeCss = readFileSync(join(import.meta.dir, 'default-theme.css'), 'utf8');
const globalCss = readFileSync(join(import.meta.dir, 'global.css'), 'utf8');
const crumbs = readFileSync(
    join(import.meta.dir, '../features/shell/band-breadcrumbs.tsx'),
    'utf8'
);
const focusSection = themeCss.slice(themeCss.lastIndexOf('@layer utilities {'));

test('focus reads from one set of tokens', () => {
    expect(themeCss).toContain('--focus-ring-width: 1.5px;');
    expect(themeCss).toContain('--focus-ring-offset: 1px;');
    expect(themeCss).toContain('--field-border-focus: var(--focus);');
    expect(themeCss).toContain('--ring-offset-width: var(--focus-ring-offset);');
});

test('no rule draws its own focus ring outside the shared set', () => {
    expect(themeCss).not.toMatch(/2px var\(--focus\)/u);
    expect(themeCss).not.toMatch(/outline: 2px solid var\(--focus\)/u);
});

test('controls ring on keyboard focus only, fields change their edge with no ring', () => {
    expect(focusSection).toContain('outline: var(--focus-ring-width) solid var(--focus);');
    expect(focusSection).toContain(':focus-visible:not([data-focused])');
    expect(focusSection).toContain('border-color: var(--field-border-focus);');
    expect(focusSection).toContain('--tw-inset-ring-shadow: var(--field-focus-edge);');
});

test('a composer only steps its edge toward the ink', () => {
    const composer = focusSection.slice(focusSection.indexOf('.prompt-input {'));
    expect(composer.slice(0, composer.indexOf('}'))).toContain(
        'var(--foreground) var(--composer-focus-ink)'
    );
});

test('an overlay container never rings, even on a keyboard open', () => {
    const ringed = focusSection.slice(
        focusSection.indexOf(':is([data-focus-visible], :focus-visible:not([data-focused])):not(')
    );
    const exclusions = ringed.slice(0, ringed.indexOf(') {'));
    expect(exclusions).toContain("[role='dialog']");
    expect(exclusions).toContain("[role='alertdialog']");
    expect(focusSection).toMatch(
        /:is\(\[role='dialog'\], \[role='alertdialog'\]\):focus-visible \{\s*outline: none;/u
    );
});

test('an in-place field shows only its caret', () => {
    const field = themeCss.slice(
        themeCss.indexOf('.heading-field .input,\n    .heading-field .input:is(')
    );
    const rule = field.slice(0, field.indexOf('}'));
    expect(rule).toContain('box-shadow: none;');
    expect(rule).toContain('caret-color: var(--foreground);');
    expect(themeCss).not.toMatch(/\.heading-field[^{]*\{[^}]*inset 0 -1px/u);
});

test('the global fallback uses the same thin ring', () => {
    expect(globalCss).toContain('outline: var(--focus-ring-width) solid var(--focus);');
    expect(globalCss).toContain('outline-offset: var(--focus-ring-offset);');
});

test('a box that clips its controls leaves room for their rings', () => {
    expect(themeCss).toContain(
        '--focus-ring-room: calc(var(--focus-ring-width) + var(--focus-ring-offset));'
    );
    const room = focusSection.slice(focusSection.indexOf('.focus-room,'));
    const rule = room.slice(0, room.indexOf('}'));
    expect(rule).toContain('.tabs__list-container__scroller');
    expect(rule).toContain('margin: calc(var(--focus-ring-room) * -1);');
    expect(rule).toContain('padding: var(--focus-ring-room);');
    expect(crumbs).toContain('focus-room min-w-0 overflow-hidden');
});

test('a full-width Activity row rings inside its own edge', () => {
    const inset = focusSection.slice(focusSection.indexOf('.menu-item,'));
    expect(inset.slice(0, inset.indexOf('}'))).toContain('[data-log-header]');
});
