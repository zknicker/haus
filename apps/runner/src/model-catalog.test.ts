import { expect, test } from 'bun:test';
import { computerRuntimeSchema, modelProviderFor } from '@haus/api';
import { runnerModelCatalog } from './model-catalog.ts';
import { harnessFor } from './turn/runtime-driver.ts';

test('every catalog family is a valid Computer runtime with one provider and one harness', () => {
    const catalog = runnerModelCatalog();

    expect(catalog.map((runtime) => computerRuntimeSchema.parse(runtime))).toEqual(catalog);
    expect(
        catalog.map((runtime) => [
            runtime.id,
            [...new Set(runtime.models.map((model) => modelProviderFor(model.id)))],
            [...new Set(runtime.models.map((model) => harnessFor(model.id)))],
        ])
    ).toEqual([
        ['claude-code', ['claude'], ['claude-agent-sdk']],
        ['codex', ['chatgpt'], ['pi-durable']],
        ['grok-build', ['xai'], ['pi-durable']],
        ['gemini', ['gemini'], ['pi-durable']],
        ['openrouter', ['openrouter'], ['pi-durable']],
    ]);
});
