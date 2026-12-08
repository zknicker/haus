import { expect, test } from 'bun:test';
import { pinnedBehindHead } from './artifact-pinned-revision.ts';

test('only a pinned revision older than a loaded head offers the latest', () => {
    expect(pinnedBehindHead('rev_1', 'rev_2')).toBe(true);
    expect(pinnedBehindHead('rev_2', 'rev_2')).toBe(false);
    expect(pinnedBehindHead(undefined, 'rev_2')).toBe(false);
    expect(pinnedBehindHead('rev_1', undefined)).toBe(false);
});
