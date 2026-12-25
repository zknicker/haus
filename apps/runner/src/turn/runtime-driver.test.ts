import { expect, test } from 'bun:test';
import { modelProviderFor } from '@haus/api';
import { curatedModels } from '../model-catalog.ts';
import { type HarnessId, harnessFor } from './runtime-driver.ts';

test('every curated model runs on one harness', () => {
    const harnesses = curatedModels.map((family) => {
        const picked = new Set<HarnessId>(
            family.modelIds.map((modelId) =>
                harnessFor({ modelId, provider: modelProviderFor(modelId) })
            )
        );
        return `${family.label}: ${[...picked].join(', ')}`;
    });

    expect(harnesses).toEqual([
        'Claude: claude-agent-sdk',
        'ChatGPT: codex-app-server',
        'Grok: pi-durable',
        'Gemini: pi-durable',
        'OpenRouter: pi-durable',
    ]);
});

test('a GPT model reached through OpenRouter stays on Pi', () => {
    expect(harnessFor({ modelId: 'openai/gpt-6.2-sol', provider: 'openrouter' })).toBe(
        'pi-durable'
    );
});
