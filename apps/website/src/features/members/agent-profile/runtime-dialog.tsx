import type { Agent, ComputerInventory, ModelConnection } from '@haus/api';
import { Modal } from '@heroui/react';
import { RunnerModelForm } from './runner-model-form.tsx';
import type { RuntimeConfigDraft } from './runtime-model.ts';

type Runtime = ComputerInventory['runtimes'][number];

export function RuntimeDialog({
    agent,
    connections,
    onOpenChange,
    onSave,
    open,
    runtimes,
}: {
    agent: Agent;
    connections: ModelConnection[];
    onOpenChange: (open: boolean) => void;
    onSave: (draft: RuntimeConfigDraft) => void;
    open: boolean;
    runtimes: Runtime[];
}) {
    return (
        <Modal.Backdrop isDismissable isOpen={open} onOpenChange={onOpenChange}>
            <Modal.Container size="md">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <RunnerModelForm
                        agent={agent}
                        connections={connections}
                        onSave={onSave}
                        runtimes={runtimes}
                    />
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}
