import type { Agent, Reminder } from '@haus/api';
import { Drawer } from '@heroui/react';
import { useReminderCancel } from '../../../hooks/members/use-reminder-cancel.ts';
import { useHeld } from '../../../hooks/use-held.ts';
import { ReminderDetailPanel } from './reminder-detail-panel.tsx';

export function ReminderSheet({
    agent,
    onOpenChange,
    reminder,
    serverId,
    serverSlug,
}: {
    agent: Agent;
    onOpenChange: (open: boolean) => void;
    reminder: Reminder | null;
    serverId: string;
    serverSlug: string;
}) {
    const cancel = useReminderCancel(serverId);
    const shown = useHeld(reminder);

    return (
        <Drawer.Backdrop isDismissable isOpen={reminder !== null} onOpenChange={onOpenChange}>
            <Drawer.Content placement="right">
                <Drawer.Dialog className="w-[34rem]">
                    <Drawer.CloseTrigger />
                    {shown ? (
                        <ReminderDetailPanel
                            agentName={agent.displayName}
                            key={shown.id}
                            onCancelReminder={() => {
                                cancel(shown);
                                onOpenChange(false);
                            }}
                            onClose={() => onOpenChange(false)}
                            reminder={shown}
                            serverId={serverId}
                            serverSlug={serverSlug}
                        />
                    ) : null}
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    );
}
