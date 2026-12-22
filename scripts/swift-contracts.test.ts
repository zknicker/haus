import { expect, test } from 'bun:test';
import * as z from 'zod';
import samples from '../apps/ios-swift/Tests/HausModelsTests/contracts.json' with { type: 'json' };
import * as api from '../packages/haus-api/src/index.ts';

const schemas = new Map<string, unknown>(Object.entries(api));

test.each(Object.entries(samples))('the Swift sample for %s matches the API', (name, sample) => {
    const schema = schemas.get(name);
    if (!(schema instanceof z.ZodType)) {
        throw new Error(
            `@haus/api has no ${name}. Update contracts.json and ServerContractTests.swift.`
        );
    }
    const result = z.safeParse(schema, sample);
    const fix =
        'Update this sample in contracts.json, then run `swift test --filter ServerContractTests` in apps/ios-swift.';
    expect(result.error, fix).toBeUndefined();
    expect(result.data, fix).toEqual(sample);
});
