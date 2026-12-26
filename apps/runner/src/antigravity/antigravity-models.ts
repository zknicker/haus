import type { AgentReasoningEffort, ComputerRuntime } from '@haus/api';

const contextWindow = 1_048_576;
const toExtraHigh = ['low', 'medium', 'high', 'xhigh'] as const;
const toHigh = ['low', 'medium', 'high'] as const;

const antigravityModels = [
    {
        compactAtTokens: 256_000,
        id: 'gemini-4-neon',
        label: 'Gemini 4 Neon',
        reasoningEfforts: toExtraHigh,
    },
    {
        compactAtTokens: 512_000,
        id: 'gemini-4-carbon',
        label: 'Gemini 4 Carbon',
        reasoningEfforts: toHigh,
    },
    {
        compactAtTokens: 256_000,
        id: 'gemini-4-hydrogen',
        label: 'Gemini 4 Hydrogen',
        reasoningEfforts: toExtraHigh,
    },
    {
        compactAtTokens: 256_000,
        id: 'gemini-helium',
        label: 'Gemini Helium',
        reasoningEfforts: toExtraHigh,
    },
] as const;

export function antigravityCatalog() {
    const models: ComputerRuntime['models'] = antigravityModels.map(
        ({ id, label, reasoningEfforts }) => ({
            contextWindow,
            id,
            label,
            reasoningEfforts: [...reasoningEfforts],
        })
    );
    return models;
}

export function antigravityModel(modelId: string) {
    const model = antigravityModels.find(({ id }) => id === modelId);
    if (!model) {
        throw new Error(`Unknown model ${modelId}.`);
    }
    const { compactAtTokens, reasoningEfforts } = model;
    return {
        compactAtTokens,
        contextWindow,
        idAt(effort: AgentReasoningEffort) {
            const level =
                effort === 'default'
                    ? 'high'
                    : (reasoningEfforts.find((offered) => offered === effort) ??
                      reasoningEfforts.at(-1));
            return `${modelId}-${level}`;
        },
    };
}
