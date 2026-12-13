import * as React from 'react';
import { useAgentCreate } from '../../hooks/members/use-agent-create.ts';
import { AgentCreationDialog } from './agent-creation-dialog.tsx';
import type { AgentCreationSubmitValues } from './agent-creation-form.tsx';

interface CreateAgentDialogProps {
    onCreated: (agentId: string) => void;
    onOpenChange: (open: boolean) => void;
    open: boolean;
    serverId: string;
}

export function CreateAgentDialog({
    onCreated,
    onOpenChange,
    open,
    serverId,
}: CreateAgentDialogProps) {
    const { createAgent, error, isPending, reset } = useAgentCreate(serverId);

    const submit = React.useCallback(
        async (values: AgentCreationSubmitValues) => {
            const result = await createAgent({
                ...values,
                serverId,
            });
            return { agentId: result.agent.id };
        },
        [createAgent, serverId]
    );

    const handleOpenChange = React.useCallback(
        (next: boolean) => {
            if (!next) {
                reset();
            }
            onOpenChange(next);
        },
        [reset, onOpenChange]
    );

    return (
        <AgentCreationDialog
            error={error}
            isPending={isPending}
            onCreated={onCreated}
            onOpenChange={handleOpenChange}
            onSubmit={submit}
            open={open}
            serverId={serverId}
        />
    );
}
