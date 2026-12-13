import {
    type Agent,
    type ComputerInventory,
    type ComputerRuntime,
    modelDefaultReasoningEffort,
} from '@haus/api';
import type { HausOutputs } from '../../lib/haus-server.tsx';
import { computerLabel } from '../computers/presentation.ts';
import type { AgentCreationSubmitValues, ReportedComputer } from './agent-creation-contract.ts';

type Computer = HausOutputs['computer']['list'][number];

export function creatableComputers(
    computers: readonly Computer[],
    runnerModels: readonly ComputerRuntime[]
) {
    return computers
        .filter(
            (computer) => computer.attachedByCurrentUser || computer.agentAccessScope === 'shared'
        )
        .map(
            (computer) =>
                ({
                    id: computer.id,
                    inventory: {
                        ...(computer.reportedInventory ?? {}),
                        runtimes: [...runnerModels],
                    } as ComputerInventory,
                    label: computerLabel(computer),
                }) satisfies ReportedComputer
        )
        .filter((computer) => computer.inventory.runtimes.length > 0);
}

export function resolveAgentCreationDefaults(
    reported: readonly ReportedComputer[],
    agents: readonly Agent[]
) {
    const [anchor] = agents;
    const computer =
        reported.find((entry) => entry.id === anchor?.computerId) ?? reported[0] ?? null;
    const runtime =
        computer?.inventory.runtimes.find((entry) => entry.id === anchor?.desiredRuntimeId) ??
        computer?.inventory.runtimes[0];
    const model =
        runtime?.models.find((entry) => entry.id === anchor?.desiredModelId) ?? runtime?.models[0];

    return {
        computerId: computer?.id ?? '',
        modelId: model?.id ?? '',
        reasoningEffort: anchor?.desiredReasoningEffort ?? modelDefaultReasoningEffort(model ?? {}),
        runtimeId: runtime?.id ?? '',
    } satisfies Pick<
        AgentCreationSubmitValues,
        'computerId' | 'modelId' | 'reasoningEffort' | 'runtimeId'
    >;
}
