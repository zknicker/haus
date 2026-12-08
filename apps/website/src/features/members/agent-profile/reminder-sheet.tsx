import type { Agent, Reminder } from '@haus/api';
import { Sheet } from '@heroui-pro/react';
import * as React from 'react';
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
    const held = React.useRef(reminder);
    if (reminder) {
        held.current = reminder;
    }
    const shown = reminder ?? held.current;

    return (
        <Sheet
            isHandleOnly
            isOpen={reminder !== null}
            onOpenChange={onOpenChange}
            placement="right"
        >
            <Sheet.Backdrop>
                <Sheet.Content className="w-[34rem]">
                    <Sheet.Dialog>
                        <Sheet.CloseTrigger />
                        {shown ? (
                            <ReminderDetailPanel
                                agentId={agent.id}
                                agentName={agent.displayName}
                                key={shown.id}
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
