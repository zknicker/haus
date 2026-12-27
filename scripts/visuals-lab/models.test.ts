import { expect, test } from 'bun:test';
import { runnerModelCatalog } from '../../apps/runner/src/model-catalog.ts';
import { models } from './models.mjs';

test('every lab model is one the Agent runner offers', () => {
    const offered = runnerModelCatalog().flatMap((family) =>
        family.models.map(({ id }) => `${family.id}/${id}`)
    );

    expect(offered).toEqual(
        expect.arrayContaining(models.map((model) => `${model.runtime}/${model.model}`))
    );
});
