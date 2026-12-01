import { expect, test } from 'bun:test';
import { formatMemoryBlock, memoryCharacterCap, memoryWarningCharacters } from './memory-block.ts';

test('the warning sits at three quarters of a 16,000-character cap', () => {
    expect(memoryCharacterCap).toBe(16_000);
    expect(memoryWarningCharacters).toBe(12_000);
});

test('a file over the cap is cut at a line boundary with a notice to rewrite it now', () => {
    const line = `${'x'.repeat(99)}\n`;
    const block = formatMemoryBlock(line.repeat(200));
    const body = block.split('\n').filter((entry) => entry === 'x'.repeat(99));
    expect(body).toHaveLength(160);
    expect(body.join('\n').length).toBeLessThanOrEqual(memoryCharacterCap);
    expect(block).toContain(
        '[MEMORY.md is 19,999 characters, over the 16,000-character limit, so Haus cut it at the last full line above and the rest did not arrive. Rewrite MEMORY.md now as an index:'
    );
    expect(block).toContain('move detail into a note in notes/');
});

test('a line ending exactly at the cap is kept whole', () => {
    const block = formatMemoryBlock(
        `${'x'.repeat(7999)}\n${'y'.repeat(8000)}\n${'z'.repeat(10)}\n`
    );
    expect(block).toContain('y'.repeat(8000));
    expect(block).not.toContain('zzz');
    expect(block).toContain('-character limit');
});

test('a file past the warning arrives whole with a one-line notice naming the moves', () => {
    const content = `${'w'.repeat(99)}\n`.repeat(130);
    const block = formatMemoryBlock(content);
    expect(block).toContain(content.trimEnd());
    const notice = block.split('\n').filter((entry) => entry.startsWith('[MEMORY.md'));
    expect(notice).toEqual([
        '[MEMORY.md is 12,999 of 16,000 characters. Make room before it fills: move detail into a note in notes/ and leave a one-line pointer, and merge or drop stale lines. Shortening words or dropping spaces saves little and makes it harder to read.]',
    ]);
});

test('a file within the warning is delivered whole with no notice', () => {
    const block = formatMemoryBlock('# Kit\n\n## Role\nRelease manager.\n');
    expect(block).toContain('## Role\nRelease manager.\n</haus-memory>');
    expect(block).not.toContain('[MEMORY.md');
});
