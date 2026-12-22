import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import type { McpConnection } from './mcp-server-shared.ts';

export type McpDestructiveAction = 'delete' | 'disconnect' | 'replace-credentials';

const labels: Record<McpDestructiveAction, string> = {
    delete: 'Remove',
    disconnect: 'Disconnect',
    'replace-credentials': 'Replace credentials',
};

export function ConnectionDestructiveDialog({
    action,
    connection,
    onConfirm,
    onOpenChange,
}: {
    action: McpDestructiveAction | null;
    connection: McpConnection;
    onConfirm: () => void;
    onOpenChange: (open: boolean) => void;
}) {
    if (!action) {
        return null;
    }
    const removal =
        action === 'delete'
            ? 'Removes this connection and its saved credentials from this Haus Server. '
            : '';
    return (
        <ConfirmDialog
            body={`${removal}${projectEffect(action, connection)}`}
            confirmLabel={labels[action]}
            heading={`${labels[action]} ${connection.name}${action === 'delete' ? ' from Haus' : ''}?`}
            isOpen
            onConfirm={onConfirm}
            onOpenChange={onOpenChange}
            status="danger"
        />
    );
}

function projectEffect(action: McpDestructiveAction, connection: McpConnection) {
    if (connection.projects.length === 0) {
        return 'No Projects use this connection.';
    }
    const names = connection.projects.map((project) => `#${project.name}`).join(', ');
    return action === 'replace-credentials'
        ? `${names} keep access and will use the new credentials.`
        : `${names} will lose access to this connection.`;
}
