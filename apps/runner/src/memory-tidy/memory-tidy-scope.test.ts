import { expect, test } from 'bun:test';
import { commandInsideFolder } from './memory-tidy-scope.ts';

const scope = { base: '.', folder: 'drive/agents/blippy' };
const own = 'drive/agents/blippy/notes/billing.md';

test('a tidy checks path options against its own folder', async () => {
    for (const script of [
        `cp --target-directory=drive/projects/acme ${own}`,
        `cp --target-directory drive/projects/acme ${own}`,
        `cp -t drive/projects/acme ${own}`,
        `cp -rt drive/projects/acme ${own}`,
        `mv -tdrive/projects/acme ${own}`,
        `touch -r drive/projects/acme/AGENTS.md ${own}`,
        `rg -e billing drive/projects/acme`,
    ]) {
        expect(await commandInsideFolder(script, scope)).toBe(false);
    }
    for (const script of [
        `cp --target-directory=drive/agents/blippy/archive ${own}`,
        `mv -t drive/agents/blippy/archive ${own}`,
        `rm -rf drive/agents/blippy/old`,
        `head -n 5 ${own}`,
        `tail -20 ${own}`,
        `rg -n -e billing -g '*.md' drive/agents/blippy`,
        `ls -la -- drive/agents/blippy/notes`,
    ]) {
        expect(await commandInsideFolder(script, scope)).toBe(true);
    }
});

test('a tidy refuses options it does not know', async () => {
    for (const script of [
        `cp --preserve=all ${own} drive/agents/blippy/copy.md`,
        `cp --target=drive/projects/acme ${own}`,
        `cp -t`,
        `cp -rx ${own} drive/agents/blippy/copy.md`,
        `rg --pre=./run.sh billing drive/agents/blippy`,
        `tail -f ${own}`,
        `wc --files0-from=drive/agents/blippy/list`,
        `rm --force=yes drive/agents/blippy/old`,
    ]) {
        expect(await commandInsideFolder(script, scope)).toBe(false);
    }
});
