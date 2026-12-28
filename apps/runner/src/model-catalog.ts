import type { ComputerRuntime } from '@haus/api';
import { antigravityCatalog } from './antigravity/antigravity-models.ts';

const reasoningEfforts = ['low', 'medium', 'high', 'xhigh', 'max'] as const;

const listedModels = [
    {
        id: 'claude-code',
        label: 'Claude',
        models: [
            { contextWindow: 1_000_000, id: 'claude-fable-5-2', label: 'Claude Fable 5.2' },
            { contextWindow: 1_000_000, id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
            { contextWindow: 1_000_000, id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
            { contextWindow: 1_000_000, id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
        ],
    },
    {
        id: 'codex',
        label: 'ChatGPT',
        models: [
            { contextWindow: 500_000, id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
            { contextWindow: 272_000, id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra' },
            { contextWindow: 500_000, id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol' },
            { contextWindow: 500_000, id: 'gpt-6.1-terra', label: 'GPT-6.1 Terra' },
            { contextWindow: 272_000, id: 'gpt-6-luna', label: 'GPT-6 Luna' },
        ],
    },
] as const;

export function runnerModelCatalog() {
    const families: ComputerRuntime[] = listedModels.map(({ id, label, models }) => ({
        id,
        label,
        models: models.map((model) => ({ ...model, reasoningEfforts: [...reasoningEfforts] })),
    }));
    const gemini: ComputerRuntime = { id: 'gemini', label: 'Gemini', models: antigravityCatalog() };
    return [...families, gemini];
}
