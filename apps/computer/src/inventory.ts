import type { AgentReasoningEffort, ComputerInventory, ComputerModelFeature } from '@haus/api';
import { type ComputerRuntimeId, computerRuntimeCatalog } from '@haus/api/computer-runtime';
import { detectComputerUseReadiness } from './desktop/desktop-readiness.ts';
import { resolveRuntimeById } from './runtime-discovery.ts';
import { supportsSubagents } from './runtime/runtime-subagents.ts';

type ComputerRuntime = ComputerInventory['runtimes'][number];

const knownRuntimes: ComputerRuntime[] = [
    supportedRuntime('codex', [
        { id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' },
        { id: 'gpt-5.6-terra', label: 'GPT-5.6 Terra' },
        { id: 'gpt-5.6-luna', label: 'GPT-5.6 Luna' },
        { id: 'gpt-6-astra', label: 'GPT-6 Astra' },
        { id: 'gpt-6.1-sol', label: 'GPT-6.1 Sol' },
        { id: 'gpt-6-sol', label: 'GPT-6 Sol' },
        { id: 'gpt-6-luna', label: 'GPT-6 Luna' },
        { id: 'gpt-6.2-sol', label: 'GPT-6.2 Sol' },
        { id: 'gpt-6.3-astra', label: 'GPT-6.3 Astra' },
    ]),
    supportedRuntime('claude-code', [
        { id: 'claude-opus-4-8', label: 'Claude Opus 4.8' },
        { id: 'claude-sonnet-5', label: 'Claude Sonnet 5' },
        { id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5' },
        { id: 'claude-fable-5-1', label: 'Claude Fable 5.1' },
        { id: 'claude-opus-5-5', label: 'Claude Opus 5.5' },
        { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5' },
        { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5' },
    ]),
    supportedRuntime('grok-build', [
        { id: 'grok-4.6', label: 'Grok 4.6' },
        { id: 'grok-4.5', label: 'Grok 4.5' },
        { id: 'grok-4.7', label: 'Grok 4.7' },
        { id: 'grok-4.7-build-fast', label: 'Grok 4.7 Fast' },
    ]),
];

export async function detectFullInventory(options: { dataRoot: string; searchPath?: string }) {
    const computerUse = await detectComputerUseReadiness({ dataRoot: options.dataRoot });
    return {
        ...detectInventory(options),
        ...(computerUse ? { computerUse } : {}),
    } satisfies ComputerInventory;
}

export function detectInventory(options: { searchPath?: string } = {}) {
    const override = process.env.HAUS_COMPUTER_INVENTORY;
    if (override) {
        return JSON.parse(override) as ComputerInventory;
    }
    const runtimes = knownRuntimes.filter(
        (runtime) => resolveRuntimeById(runtime.id, options) !== null
    );
    return { runtimes } satisfies ComputerInventory;
}

function supportedRuntime(id: ComputerRuntimeId, models: ComputerRuntime['models']) {
    const runtime = computerRuntimeCatalog.find((candidate) => candidate.id === id);
    if (!runtime) {
        throw new Error(`Missing supported Computer runtime ${id}.`);
    }
    return {
        ...runtime,
        models: models.map((model) => ({
            ...model,
            defaultReasoningEffort:
                id === 'claude-code' && model.id === 'claude-haiku-4-5' ? 'default' : 'medium',
            reasoningEfforts: reasoningEffortsForModel(id, model.id),
            features: featuresForRuntime(id),
        })),
    } satisfies ComputerRuntime;
}

export function reasoningEffortsForModel(runtimeId: ComputerRuntimeId, modelId: string) {
    if (runtimeId === 'claude-code' && modelId === 'claude-haiku-4-5') {
        return ['default'] satisfies AgentReasoningEffort[];
    }
    if (runtimeId === 'grok-build') {
        return (
            modelId === 'grok-4.5' ? ['low', 'medium', 'high'] : ['low', 'medium', 'high', 'xhigh']
        ) satisfies AgentReasoningEffort[];
    }
    return ['low', 'medium', 'high', 'xhigh', 'max'] satisfies AgentReasoningEffort[];
}

export function featuresForRuntime(runtimeId: ComputerRuntimeId) {
    const features: ComputerModelFeature[] = [];
    if (supportsSubagents(runtimeId)) {
        features.push('subagents');
    }
    if (runtimeId === 'codex' || runtimeId === 'grok-build') {
        features.push('image-generation');
    }
    return features;
}
