import type { Agent } from '@haus/api';
import { Button } from '@heroui/react';
import { CellError, CellFact, OptionCell } from '../../../components/ui/cell-row.tsx';
import { useAgentMachineChange } from './agent-machine-row.tsx';

export function AgentMachineCell({ agent, canEdit }: { agent: Agent; canEdit: boolean }) {
    const machine = useAgentMachineChange(agent);

    return (
        <>
            {machine.pending ? (
                <CellFact label="Machine">
                    <span className="cell-row__value-content">
                        <span className="truncate">{machine.pending}</span>
                        {canEdit ? (
                            <Button
                                isPending={machine.isPending}
                                onPress={machine.cancelMove}
                                size="sm"
                                variant="ghost"
                            >
                                Cancel move
                            </Button>
                        ) : null}
                    </span>
                </CellFact>
            ) : (
                <OptionCell
                    isDisabled={!machine.isReady}
                    isReadOnly={!canEdit}
                    label="Machine"
                    onChange={machine.choose}
                    options={machine.options.map((option) => ({
                        description: option.online ? 'Online' : 'Offline',
                        id: option.id,
                        label: option.label,
                    }))}
                    value={machine.currentId}
                />
            )}
            <CellError>{machine.error}</CellError>
            {machine.dialog}
        </>
    );
}
