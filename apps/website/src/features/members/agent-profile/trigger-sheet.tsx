import type { Agent, Trigger } from '@haus/api';
import { Sheet } from '@heroui/react';
import * as React from 'react';
import { useTriggerDelete } from '../../../hooks/members/use-trigger-delete.ts';
import { useHeld } from '../../../hooks/use-held.ts';
import type { TriggerSheetMode } from './agent-trigger-model.ts';
import { TriggerCreatePanel } from './trigger-create-panel.tsx';
import { TriggerDetailPanel } from './trigger-detail-panel.tsx';
import type { TriggerMintedSecret } from './trigger-webhook-card.tsx';

export function TriggerSheet({
    agent,
    mode,
    onCreated,
    onOpenChange,
    serverId,
}: {
    agent: Agent;
    mode: TriggerSheetMode | null;
    onCreated: (trigger: Trigger) => void;
    onOpenChange: (open: boolean) => void;
    serverId: string;
}) {
    const [secret, setSecret] = React.useState<TriggerMintedSecret | null>(null);
    const remove = useTriggerDelete(serverId, agent.id);
    const shown = useHeld(mode);
    const dialog = React.useRef<HTMLDivElement>(null);
    const takeFocus = () => dialog.current?.focus();

    const close = () => {
        setSecret(null);
        onOpenChange(false);
    };

    return (
        <Sheet
            isOpen={mode !== null}
            onOpenChange={(open) => {
                if (!open) {
                    close();
                }
            }}
            placement="right"
        >
            <Sheet.Backdrop>
                <Sheet.Content className="w-[34rem]">
                    <Sheet.Dialog ref={dialog}>
                        <Sheet.CloseTrigger />
                        {shown?.kind === 'create' ? (
                            <TriggerCreatePanel
                                agent={agent}
                                onCancel={close}
                                onCreated={(created, minted) => {
                                    takeFocus();
                                    setSecret(minted);
                                    onCreated(created);
                                }}
                                serverId={serverId}
                            />
                        ) : null}
                        {shown?.kind === 'detail' ? (
                            <TriggerDetailPanel
                                agent={agent}
                                key={shown.trigger.id}
                                onClose={close}
                                onDelete={() => {
                                    void remove(shown.trigger.id);
                                    close();
                                }}
                                onRotated={setSecret}
                                secret={secret?.triggerId === shown.trigger.id ? secret : null}
                                serverId={serverId}
                                takeFocus={takeFocus}
                                trigger={shown.trigger}
                            />
                        ) : null}
                    </Sheet.Dialog>
                </Sheet.Content>
            </Sheet.Backdrop>
        </Sheet>
    );
}
