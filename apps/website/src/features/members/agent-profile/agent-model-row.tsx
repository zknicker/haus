import { type Agent, agentReasoningEffortLabels } from '@haus/api';
import * as React from 'react';
import { CellButton, CellFact } from '../../../components/ui/cell-row.tsx';
import { useModelConnections } from '../../../hooks/servers/use-model-connections.ts';
import { AgentRuntimeDialog } from './agent-runtime.tsx';
import { resolveRuntimeConfig } from './runtime-model.ts';

export function AgentModelRow({ agent, canEdit }: { agent: Agent; canEdit: boolean }) {
    const [open, setOpen] = React.useState(false);
    const catalog = useModelConnections(agent.serverId).data?.runnerModels;
    const execution = resolveRuntimeConfig(agent, catalog ?? []);
    const value = catalog
        ? `${execution.modelLabel} · ${agentReasoningEffortLabels[agent.desiredReasoningEffort]}`
        : null;
    if (!canEdit) {
        return <CellFact label="Model">{value}</CellFact>;
    }
    return (
        <>
            <CellButton label="Model" onPress={() => setOpen(true)} value={value} />
            <AgentRuntimeDialog
                agent={agent}
                onOpenChange={setOpen}
                open={open}
                serverId={agent.serverId}
            />
        </>
    );
}
