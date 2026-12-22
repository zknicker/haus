import type { Agent, Reminder } from '@haus/api';
import { Sheet } from '@heroui/react';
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
        <Sheet isOpen={reminder !== null} onOpenChange={onOpenChange} placement="right">
            <Sheet.Backdrop>
                <Sheet.Content className="w-[34rem]">
                    <Sheet.Dialog>
                        <Sheet.CloseTrigger />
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
                    </Sheet.Dialog>
                </Sheet.Content>
            </Sheet.Backdrop>
        </Sheet>
    );
}
