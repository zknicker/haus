import type { Agent, Trigger } from '@haus/api';
import { Sheet } from '@heroui-pro/react';
import * as React from 'react';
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
    const held = React.useRef(mode);
    if (mode) {
        held.current = mode;
    }
    const shown = mode ?? held.current;

    const close = () => {
        setSecret(null);
        onOpenChange(false);
    };

    return (
        <Sheet
            isHandleOnly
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
                    <Sheet.Dialog>
                        <Sheet.CloseTrigger />
                        {shown?.kind === 'create' ? (
                            <TriggerCreatePanel
                                agent={agent}
                                onCancel={close}
                                onCreated={(created, minted) => {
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
                                onRotated={setSecret}
                                secret={secret?.triggerId === shown.trigger.id ? secret : null}
                                serverId={serverId}
                                trigger={shown.trigger}
                            />
                        ) : null}
                    </Sheet.Dialog>
                </Sheet.Content>
            </Sheet.Backdrop>
        </Sheet>
    );
}
