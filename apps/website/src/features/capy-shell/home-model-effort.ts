import {
    modelDefaultReasoningEffort,
    modelReasoningEfforts,
    type TaskReasoningEffort,
    taskReasoningEffortSchema,
} from '@haus/api';
import type { AgentModelOption } from '../members/agent-model-options.ts';

type CatalogModel = AgentModelOption['model'];

export function homeEfforts(model: CatalogModel) {
    return modelReasoningEfforts(model).flatMap((effort) => {
        const parsed = taskReasoningEffortSchema.safeParse(effort);
        return parsed.success ? [parsed.data] : [];
    });
}

export function homeEffort(model: CatalogModel | null, chosen: TaskReasoningEffort | null) {
    if (!model) {
        return null;
    }
    const efforts = homeEfforts(model);
    if (chosen && efforts.includes(chosen)) {
        return chosen;
    }
    const fallback = modelDefaultReasoningEffort(model);
    return efforts.find((effort) => effort === fallback) ?? efforts[0] ?? null;
}
