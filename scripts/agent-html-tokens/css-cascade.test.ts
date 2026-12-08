import { describe, expect, test } from 'bun:test';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { collectCascade } from './css-cascade.ts';

const stylesheet = `
:root, :host { --ink: base; --fill: base; }
.dark, [data-theme="dark"], :host(.dark) { --ink: dark; }
:root:not(.dark) { --fill: light; }
[data-vibrant-palette="true"].dark { --ink: vibrant; }
[data-vibrant-palette="true"]:not(.dark) { --fill: vibrant; }
:root:not(.dark) .hover-card { --ink: inherit; --fill: inherit; }
.dark .bubble, .turn > .bubble { --ink: descendant; }
@layer components { .turn[data-tone="self"] .bubble { --fill: descendant; } }
`;

function cascadeFor(scheme: 'dark' | 'light') {
    const directory = mkdtempSync(join(tmpdir(), 'css-cascade-'));
    const source = join(directory, 'theme.css');
    writeFileSync(source, stylesheet);
    const cascade = collectCascade([source], scheme);

    return { fill: cascade.get('--fill')?.value, ink: cascade.get('--ink')?.value };
}

describe('collectCascade', () => {
    test('reads only declarations that land on the root element in dark', () => {
        expect(cascadeFor('dark')).toEqual({ fill: 'base', ink: 'dark' });
    });

    test('reads only declarations that land on the root element in light', () => {
        expect(cascadeFor('light')).toEqual({ fill: 'light', ink: 'base' });
    });
});
