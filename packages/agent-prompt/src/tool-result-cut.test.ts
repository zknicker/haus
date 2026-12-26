import { expect, test } from 'bun:test';
import { formatToolResultCut } from './tool-result-cut.ts';

test('a cut tool result says how much is missing and how to get it', () => {
    expect(formatToolResultCut(43_210, 10_000)).toBe(
        '[43,210 bytes left out here. A tool result reaches you with at most 10,000 bytes, so ask for a narrower part to read the rest.]'
    );
});
