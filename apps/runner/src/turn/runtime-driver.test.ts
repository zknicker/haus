import { expect, test } from 'bun:test';
import { modelProviderFor, type RunnerSessionPolicy } from '@haus/api';
import { curatedModels } from '../model-catalog.ts';
import { type HarnessId, harnessFor } from './runtime-driver.ts';

const captain: RunnerSessionPolicy = {
    idleCompaction: true,
    kind: 'captain',
    memoryPath: null,
    rulePaths: [],
    task: null,
    warmIdleMs: 1000,
};
const task: RunnerSessionPolicy = { ...captain, kind: 'task' };

test('every curated model runs on one harness as a Task and one as a Captain', () => {
    const harnesses = (policy: RunnerSessionPolicy | null) =>
        curatedModels.map((family) => {
            const picked = new Set<HarnessId>(
                family.modelIds.map((modelId) =>
                    harnessFor({ modelId, policy, provider: modelProviderFor(modelId) })
                )
            );
            return `${family.label}: ${[...picked].join(', ')}`;
        });

    expect(harnesses(task)).toEqual([
        'Claude: claude-agent-sdk',
        'ChatGPT: codex-app-server',
        'Grok: pi-durable',
        'Gemini: pi-durable',
        'OpenRouter: pi-durable',
    ]);
    const captains = harnesses(captain);
    expect(captains).toEqual([
        'Claude: claude-agent-sdk',
        'ChatGPT: pi-durable',
        'Grok: pi-durable',
        'Gemini: pi-durable',
        'OpenRouter: pi-durable',
    ]);
    expect(harnesses(null)).toEqual(captains);
});

test('a GPT model reached through OpenRouter stays on Pi', () => {
    expect(
        harnessFor({ modelId: 'openai/gpt-6.2-sol', policy: task, provider: 'openrouter' })
    ).toBe('pi-durable');
});
