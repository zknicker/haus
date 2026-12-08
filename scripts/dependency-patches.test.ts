import { expect, test } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '..');
const patched: Record<string, string> = JSON.parse(
    readFileSync(join(root, 'package.json'), 'utf8')
).patchedDependencies;
const rows = documentedPatches(
    readFileSync(join(root, 'docs/operations/dependency-patches.md'), 'utf8')
);

test('every patched dependency has exactly one documented row, and every row a patch', () => {
    expect(rows.map((row) => row.key).sort()).toEqual(Object.keys(patched).sort());
});

test('every documented patch names a removal condition', () => {
    expect(rows.filter((row) => row.removeWhen === '').map((row) => row.key)).toEqual([]);
});

test('every patchedDependencies entry points at a checked-in patch without bun tag hunks', () => {
    const broken = Object.values(patched).filter((path) => {
        const file = join(root, path);
        return !existsSync(file) || readFileSync(file, 'utf8').includes('.bun-tag-');
    });
    expect(broken).toEqual([]);
});

function documentedPatches(markdown: string) {
    return markdown
        .split('\n')
        .filter((line) => line.startsWith('| `'))
        .map((line) => {
            const cells = line.split(' | ');
            return {
                key: (cells[0] ?? '').replace('| `', '').replace(/`$/, ''),
                removeWhen: (cells.at(-1) ?? '').replace(/\|$/, '').trim(),
            };
        });
}
