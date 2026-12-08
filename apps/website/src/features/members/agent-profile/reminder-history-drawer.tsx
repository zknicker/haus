import { REMINDER_HISTORY_RETENTION_DAYS, type ReminderHistoryEntry } from '@haus/api';
import { DataGrid, type DataGridColumn } from '@heroui-pro/react';
import { Chip, Drawer } from '@heroui/react';
import { Link } from 'react-router-dom';
import {
    REMINDER_HISTORY_LIMIT,
    useAgentReminderHistory,
} from '../../../hooks/members/use-agent-reminder-history.ts';
import { useViewerTimeZone } from '../../../hooks/members/use-viewer-time-zone.ts';
import { serverChatRoute } from '../../servers/server-routes.ts';
import { formatReminderTime, reminderExecutionOutcome } from './agent-reminder-model.ts';
import { formatReminderCadence } from './reminder-cadence.ts';

export function ReminderHistoryDrawer({
    agentId,
    isOpen,
    onOpenChange,
    serverId,
    serverSlug,
}: {
    agentId: string;
    isOpen: boolean;
    onOpenChange: (open: boolean) => void;
    serverId: string;
    serverSlug: string;
}) {
    const history = useAgentReminderHistory(serverId, agentId, isOpen);
    const rows = history.data;
    const viewerZone = useViewerTimeZone(serverId);
    const columns = executionColumns(serverSlug, viewerZone);

    return (
        <Drawer.Backdrop isDismissable isOpen={isOpen} onOpenChange={onOpenChange}>
            <Drawer.Content placement="right">
                <Drawer.Dialog className="w-[42rem]">
                    <Drawer.CloseTrigger />
                    <Drawer.Header>
                        <Drawer.Heading>History</Drawer.Heading>
                        <p>{retentionNote(rows?.length ?? 0)}</p>
                    </Drawer.Header>
                    <Drawer.Body>
                        <DataGrid
                            aria-label="Reminder executions"
                            columns={columns}
                            data={rows ?? []}
                            getRowId={(entry) => entry.fireId}
                            renderEmptyState={() =>
                                rows ? (
                                    <p className="text-muted py-6 text-sm">No executions yet.</p>
                                ) : null
                            }
                        />
                    </Drawer.Body>
                </Drawer.Dialog>
            </Drawer.Content>
        </Drawer.Backdrop>
    );
}

function executionColumns(
    serverSlug: string,
    viewerZone: string
): DataGridColumn<ReminderHistoryEntry>[] {
    return [
        {
            accessorKey: 'title',
            cellClassName: 'font-medium',
            header: 'Reminder',
            id: 'title',
            isRowHeader: true,
            minWidth: 160,
        },
        {
            cell: (entry) => (
                <span className="tabular-nums">
                    {formatReminderTime(entry.firedAt, viewerZone)}
                </span>
            ),
            cellClassName: 'text-muted',
            header: 'Executed (your time)',
            id: 'firedAt',
            minWidth: 150,
        },
        {
            cell: (entry) => (
                <span title={entry.repeat ?? undefined}>{formatReminderCadence(entry.repeat)}</span>
            ),
            cellClassName: 'text-muted',
            header: 'Cadence',
            id: 'repeat',
            minWidth: 100,
        },
        {
            cell: (entry) => <OutcomeCell entry={entry} />,
            header: 'Outcome',
            id: 'outcome',
            minWidth: 100,
        },
        {
            align: 'end',
            cell: (entry) =>
                entry.answer ? (
                    <Link
                        className="text-accent font-medium"
                        to={serverChatRoute(serverSlug, entry.answer.chatId)}
                    >
                        Open
                    </Link>
                ) : null,
            header: 'Answer',
            id: 'answer',
            minWidth: 70,
        },
    ];
}

function OutcomeCell({ entry }: { entry: ReminderHistoryEntry }) {
    const outcome = reminderExecutionOutcome(entry);

    if (!outcome) {
        return null;
    }
    if (outcome.kind === 'note') {
        return <span className="text-muted">{outcome.label}</span>;
    }
    return (
        <Chip className="whitespace-nowrap" color={outcome.color} size="sm" variant="soft">
            {outcome.label}
        </Chip>
    );
}

function retentionNote(count: number) {
    const retention = `History is kept for ${REMINDER_HISTORY_RETENTION_DAYS} days.`;
    return count >= REMINDER_HISTORY_LIMIT
        ? `Showing the latest ${REMINDER_HISTORY_LIMIT} · ${retention}`
        : retention;
}
