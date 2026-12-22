import { reasoningChangeResetsSession } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { type AgentDispatchConfig, readAgentDispatchConfig } from './dispatch-config.ts';
import type { AgentDeliveryRow } from './store.ts';

export type RunConfiguration = Pick<
    AgentDeliveryRow,
    'activeRunModelId' | 'activeRunReasoningEffort' | 'activeRunRuntimeId'
>;

type DesiredConfiguration = Pick<
    AgentDispatchConfig,
    'desiredModelId' | 'desiredReasoningEffort' | 'desiredRuntimeId'
>;

export function changesConfiguration(config: DesiredConfiguration, run: RunConfiguration) {
    return (
        config.desiredModelId !== run.activeRunModelId ||
        config.desiredRuntimeId !== run.activeRunRuntimeId ||
        config.desiredReasoningEffort !== run.activeRunReasoningEffort
    );
}

export function changesSession(config: DesiredConfiguration, run: RunConfiguration) {
    return (
        config.desiredModelId !== run.activeRunModelId ||
        config.desiredRuntimeId !== run.activeRunRuntimeId ||
        (config.desiredReasoningEffort !== run.activeRunReasoningEffort &&
            config.desiredRuntimeId !== null &&
            reasoningChangeResetsSession(config.desiredRuntimeId))
    );
}

export async function awaitsNewSession(
    tx: HausDatabase,
    run: RunConfiguration & { agentId: string }
) {
    const config = await readAgentDispatchConfig(tx, run.agentId);
    return config !== null && changesSession(config, run);
}
