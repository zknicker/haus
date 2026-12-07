import type { Agent } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Button } from '@heroui/react';
import * as React from 'react';
import { useAgentMachine, useSetAgentMachine } from '../../../hooks/members/use-agent-machine.ts';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { type MachineOption, machineRowView } from '../../computers/machine-model.ts';
import { MachineSelect } from '../../computers/machine-select.tsx';
import { SettingsRowError } from '../../settings/layout/settings-text.tsx';
import { MachineChangeDialog } from './machine-change-dialog.tsx';

export function AgentMachineRow({ agent, canEdit }: { agent: Agent; canEdit: boolean }) {
    const machine = useAgentMachineChange(agent);

    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Machine</ItemCard.Title>
                {machine.pending ? (
                    <ItemCard.Description className="whitespace-normal">
                        {machine.pending}
                    </ItemCard.Description>
                ) : null}
                <SettingsRowError>{machine.error}</SettingsRowError>
            </ItemCard.Content>
            <ItemCard.Action>
                {machine.pending && canEdit ? (
                    <Button
                        isPending={machine.isPending}
                        onPress={machine.cancelMove}
                        size="sm"
                        variant="secondary"
                    >
                        Cancel move
                    </Button>
                ) : (
                    <MachineSelect
                        className="settings-control--wide"
                        isDisabled={!(canEdit && machine.isReady)}
                        label="Machine"
                        onSelect={machine.choose}
                        options={machine.options}
                        value={machine.currentId}
                    />
                )}
            </ItemCard.Action>
            {machine.dialog}
        </ItemCard>
    );
}

export function useAgentMachineChange(agent: Agent) {
    const computers = useComputers(agent.serverId);
    const machine = useAgentMachine(agent.serverId, agent.id);
    const setMachine = useSetAgentMachine(agent.serverId, agent.id);
    const [target, setTarget] = React.useState<MachineOption | null>(null);
    const currentId = machine.data?.computerId ?? agent.computerId;
    const { current, options, pending } = machineRowView({
        agentId: agent.id,
        change: machine.data?.change ?? null,
        currentId,
        devices: computers.data ?? [],
    });
    const request = (computerId: string, fromLastSynced: boolean) =>
        setMachine.mutate(
            { agentId: agent.id, computerId, fromLastSynced, serverId: agent.serverId },
            { onSuccess: () => setTarget(null) }
        );

    return {
        cancelMove: () => request(currentId, false),
        choose: (id: string) => {
            setMachine.reset();
            setTarget(options.find((option) => option.id === id) ?? null);
        },
        currentId,
        dialog: target ? (
            <MachineChangeDialog
                agentName={agent.displayName}
                error={setMachine.error?.message}
                from={current}
                onConfirm={({ fromLastSynced }) => request(target.id, fromLastSynced)}
                onOpenChange={(open) => {
                    if (!open) {
                        setTarget(null);
                    }
                }}
                pending={setMachine.isPending}
                to={target}
            />
        ) : null,
        error: target ? undefined : (setMachine.error?.message ?? computers.error?.message),
        isPending: setMachine.isPending,
        isReady: Boolean(computers.data && machine.data),
        options,
        pending,
    };
}
