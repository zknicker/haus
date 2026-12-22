import type { Agent, Trigger } from '@haus/api';
import { Drawer } from '@heroui/react';
import * as React from 'react';
import { useTriggerDelete } from '../../../hooks/members/use-trigger-delete.ts';
import { useHeld } from '../../../hooks/use-held.ts';
import type { TriggerSheetMode } from './agent-trigger-model.ts';
import { TriggerCreatePanel } from './trigger-create-panel.tsx';
import { TriggerDetailPanel } from './trigger-detail-panel.tsx';
import { useTriggerSecret } from './trigger-secret.ts';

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
    const { reveal, secret } = useTriggerSecret(mode);
    const remove = useTriggerDelete(serverId, agent.id);
    const shown = useHeld(mode);
    const content = React.useRef<HTMLDivElement>(null);
    const takeFocus = () => content.current?.closest<HTMLElement>('[role="dialog"]')?.focus();

    const close = () => onOpenChange(false);

    return (
        <Drawer.Backdrop
            isDismissable
            isOpen={mode !== null}
            onOpenChange={(open) => {
                if (!open) {
                    close();
                }
            }}
        >
            <Drawer.Content placement="right">
                <Drawer.Dialog className="w-[34rem]">
                    <Drawer.CloseTrigger />
                    <div className="contents" ref={content}>
                        {shown?.kind === 'create' ? (
                            <TriggerCreatePanel
                                agent={agent}
                                onCancel={close}
                                onCreated={(created, minted) => {
                                    takeFocus();
                                    reveal(minted);
                                    onCreated(created);
                                }}
                                serverId={serverId}
                            />
                        ) : null}
                        {shown?.kind === 'detail' ? (
                            <TriggerDetailPanel
                                agent={agent}
                                isOpen={mode !== null}
                                key={shown.trigger.id}
                                onClose={close}
                                onDelete={() => {
                                    void remove(shown.trigger.id);
                                    close();
                                }}
                                onRotated={reveal}
                                secret={secret}
                                serverId={serverId}
                                takeFocus={takeFocus}
                                trigger={shown.trigger}
                            />
                        ) : null}
                    </div>
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    );
}
