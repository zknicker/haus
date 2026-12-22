import { REMINDER_HISTORY_RETENTION_DAYS, type Reminder } from '@haus/api';
import { Button, Drawer } from '@heroui/react';
import * as React from 'react';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { reminderDescription } from './agent-reminder-model.ts';
import {
    ReminderContextGroup,
    ReminderInstructionsGroup,
    ReminderScheduleGroup,
} from './reminder-detail-groups.tsx';
import { ReminderRunHistory } from './reminder-run-history.tsx';
import { reminderKind, reminderKindLabel } from './reminder-schedule-presentation.ts';

export function ReminderDetailPanel({
    agentName,
    onCancelReminder,
    onClose,
    reminder,
    serverId,
    serverSlug,
}: {
    agentName: string;
    onCancelReminder: () => void;
    onClose: () => void;
    reminder: Reminder;
    serverId: string;
    serverSlug: string;
}) {
    const [isConfirming, setConfirming] = React.useState(false);
    const kind = reminderKind(reminder);
    const instructions = reminderDescription(reminder);

    return (
        <>
            <Drawer.Header>
                <Drawer.Heading>{reminder.title}</Drawer.Heading>
                <p>{reminderKindLabel(kind)}</p>
            </Drawer.Header>
            <Drawer.Body>
                <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
                    <ReminderScheduleGroup reminder={reminder} serverId={serverId} />
                    {instructions ? <ReminderInstructionsGroup text={instructions} /> : null}
                    <ReminderContextGroup
                        reminder={reminder}
                        serverId={serverId}
                        serverSlug={serverSlug}
                    />
                    {kind === 'recurring' ? (
                        <ReminderRunHistory
                            hasScript={reminder.hasScript}
                            reminderId={reminder.id}
                            serverId={serverId}
                        />
                    ) : null}
                </div>
            </Drawer.Body>
            <Drawer.Footer>
                <Button onPress={() => setConfirming(true)} type="button" variant="danger-soft">
                    Cancel Reminder
                </Button>
                <Button onPress={onClose} type="button" variant="secondary">
                    Close
                </Button>
            </Drawer.Footer>
            <ConfirmDialog
                body={
                    kind === 'once'
                        ? `${agentName} will not be woken for it.`
                        : `${agentName} will not be woken for it again. Past runs stay in History for ${REMINDER_HISTORY_RETENTION_DAYS} days.`
                }
                confirmLabel="Cancel Reminder"
                dismissLabel="Keep"
                heading={`Cancel ${reminder.title}?`}
                isOpen={isConfirming}
                onConfirm={() => {
                    setConfirming(false);
                    onCancelReminder();
                }}
                onOpenChange={(open) => !open && setConfirming(false)}
                status="danger"
            />
        </>
    );
}
