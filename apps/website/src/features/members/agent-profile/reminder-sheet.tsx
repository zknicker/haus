import type { Agent, Reminder } from '@haus/api';
import { Sheet } from '@heroui/react';
import * as React from 'react';
import { useReminderCancel } from '../../../hooks/members/use-reminder-cancel.ts';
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
    const { cancel, error, reset } = useReminderCancel(serverId);
    const held = React.useRef(reminder);
    if (reminder) {
        held.current = reminder;
    }
    const shown = reminder ?? held.current;
    const close = () => {
        reset();
        onOpenChange(false);
    };

    return (
        <Sheet
            isOpen={reminder !== null}
            onOpenChange={(open) => (open ? onOpenChange(true) : close())}
            placement="right"
        >
            <Sheet.Backdrop>
                <Sheet.Content className="w-[34rem]">
                    <Sheet.Dialog>
                        <Sheet.CloseTrigger />
                        {shown ? (
                            <ReminderDetailPanel
                                agentName={agent.displayName}
                                error={error?.message ?? null}
                                key={shown.id}
                                onCancelReminder={() => void cancel(shown)}
                                onClose={close}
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
