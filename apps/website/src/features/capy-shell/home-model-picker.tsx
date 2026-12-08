import {
    agentReasoningEffortLabels,
    modelProviderNames,
    type TaskReasoningEffort,
    taskReasoningEffortSchema,
} from '@haus/api';
import { ModelSelector, type ModelSelectorModel } from '@heroui-pro/react';
import type { AgentModelOption } from '../members/agent-model-options.ts';
import { ModelAccountLogo } from '../settings/models/connections/model-account-mark.tsx';
import { homeEffort, homeEfforts } from './home-model-effort.ts';

export function HomeModelPicker({
    effort,
    model,
    models,
    onEffortChange,
    onModelChange,
}: {
    effort: TaskReasoningEffort | null;
    model: AgentModelOption | null;
    models: readonly AgentModelOption[];
    onEffortChange: (effort: TaskReasoningEffort) => void;
    onModelChange: (modelId: string) => void;
}) {
    return (
        <ModelSelector
            aria-label="Model"
            effort={effort ?? undefined}
            isDisabled={models.length === 0}
            models={models.map(selectorModel)}
            onChange={onModelChange}
            onEffortChange={(next) => {
                const level = taskReasoningEffortSchema.safeParse(next);
                if (level.success) {
                    onEffortChange(level.data);
                }
            }}
            value={model?.model.id}
        >
            <ModelSelector.Trigger />
            <ModelSelector.Popover>
                <ModelSelector.Search />
                <ModelSelector.List />
                <ModelSelector.Effort />
            </ModelSelector.Popover>
        </ModelSelector>
    );
}

function selectorModel(option: AgentModelOption) {
    const efforts = homeEfforts(option.model);
    const entry: ModelSelectorModel = {
        contextWindow: option.model.contextWindow ?? undefined,
        defaultEffort: homeEffort(option.model, null) ?? undefined,
        efforts: efforts.map((level) => ({
            id: level,
            label: agentReasoningEffortLabels[level],
            tone: level === 'max' ? 'max' : undefined,
        })),
        icon: <ModelAccountLogo account={option.provider} />,
        id: option.model.id,
        isDisabled: !option.connected,
        name: option.label,
        provider: modelProviderNames[option.provider],
    };
    return entry;
}
