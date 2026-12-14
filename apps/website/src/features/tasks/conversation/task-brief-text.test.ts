import { expect, test } from 'bun:test';
import { briefPreview, formatBriefProse } from './task-brief-text.ts';

test('short assignments stay intact and long Markdown opens on the goal alone', () => {
    const goal = 'Fix **retries** in `orders.ts` for [the importer](task://k3mq7xta).';
    const detailed = [goal, '', '## Scope', '', '- One', '- Two', '- Three'].join('\n');
    expect(briefPreview(goal)).toBeNull();
    expect(briefPreview(detailed)).toBe('Fix retries in orders.ts for the importer.');
    expect(formatBriefProse(detailed)).toBe(detailed);
});

test('a long plain handoff breaks at sentence boundaries without dropping text', () => {
    const original = 'Check order #123 and verify both designs before submitting. '
        .repeat(10)
        .trim();
    expect(briefPreview(original)).toBe(
        'Check order #123 and verify both designs before submitting.'
    );
    const paragraphs = formatBriefProse(original).split('\n\n');
    expect(paragraphs.length).toBeGreaterThan(1);
    expect(paragraphs.every((part) => part.endsWith('submitting.'))).toBe(true);
    expect(paragraphs.join(' ')).toBe(original);
    expect(formatBriefProse(`[${original}](https://example.com)`)).toBe(
        `[${original}](https://example.com)`
    );
});
