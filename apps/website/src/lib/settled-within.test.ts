import { expect, test } from 'bun:test';
import { settledWithin } from './settled-within.ts';

test('work that never finishes is waited on only so long', async () => {
    const work = Promise.withResolvers<void>();
    expect(await settledWithin(work.promise, 5)).toBeUndefined();
});
