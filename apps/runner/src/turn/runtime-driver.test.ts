import { expect, test } from 'bun:test';
import { modelProviderFor } from '@haus/api';
import { runnerModelCatalog } from '../model-catalog.ts';
import { type HarnessId, harnessFor } from './runtime-driver.ts';

test('every curated model runs on one harness', () => {
    const harnesses = runnerModelCatalog().map((family) => {
        const picked = new Set<HarnessId>(
            family.models.map(({ id }) =>
                harnessFor({ modelId: id, provider: modelProviderFor(id) })
            )
        );
        return `${family.label}: ${[...picked].join(', ')}`;
    });

    expect(harnesses).toEqual([
        'Claude: claude-agent-sdk',
        'ChatGPT: codex-app-server',
        'Grok: pi-durable',
        'Gemini: antigravity',
        'OpenRouter: pi-durable',
    ]);
});

test('GPT and Gemini models reached through OpenRouter stay on Pi', () => {
    const picked = ['openai/gpt-6.2-sol', 'google/gemini-4-neon'].map((modelId) =>
        harnessFor({ modelId, provider: 'openrouter' })
    );

    expect(picked).toEqual(['pi-durable', 'pi-durable']);
});
