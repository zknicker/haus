import { expect, test } from 'bun:test';
import { agentReasoningEffortSchema, computerRuntimeSchema, modelProviderFor } from '@haus/api';
import { bundledCodexModel } from './codex/codex-catalog.ts';
import { runnerModelCatalog } from './model-catalog.ts';

const catalog = runnerModelCatalog();

test('the runner catalog lists every model with its facts, one provider per family', () => {
    expect(
        catalog.map(({ id, models }) => [
            id,
            ...new Set(models.map((model) => modelProviderFor(model.id))),
        ])
    ).toEqual([
        ['claude-code', 'claude'],
        ['codex', 'chatgpt'],
        ['gemini', 'gemini'],
    ]);
    for (const runtime of catalog) {
        expect(computerRuntimeSchema.parse(runtime)).toEqual(runtime);
        for (const model of runtime.models) {
            expect(model.contextWindow).toBeGreaterThan(0);
            expect(model.label).not.toBe(model.id);
        }
    }
    expect(catalog[0]?.models[1]).toEqual({
        contextWindow: 1_000_000,
        id: 'claude-opus-5-5',
        label: 'Claude Opus 5.5',
        reasoningEfforts: ['low', 'medium', 'high', 'xhigh', 'max'],
    });
});

test.each(catalog.find(({ id }) => id === 'codex')?.models ?? [])(
    '$id has the window and the efforts Codex gives it',
    async ({ contextWindow, id, reasoningEfforts }) => {
        const model = await bundledCodexModel(id, {});
        const taken = model.supported_reasoning_levels.flatMap(({ effort }) => {
            const known = agentReasoningEffortSchema.safeParse(effort);
            return known.success ? [known.data] : [];
        });

        expect({ contextWindow, reasoningEfforts }).toEqual({
            contextWindow: model.context_window,
            reasoningEfforts: taken,
        });
    }
);
