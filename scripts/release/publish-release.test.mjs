import { expect, test } from 'bun:test';
import { releaseTagArgs } from './release-publication.mjs';

test('annotated release tags carry a runner-local bot identity', () => {
    expect(releaseTagArgs('v1.2.3', 'a'.repeat(40))).toEqual([
        '-c',
        'user.name=github-actions[bot]',
        '-c',
        'user.email=41898282+github-actions[bot]@users.noreply.github.com',
        'tag',
        '-a',
        'v1.2.3',
        'a'.repeat(40),
        '-m',
        'v1.2.3',
    ]);
});
