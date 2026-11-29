import { AlertDialog, Button } from '@heroui/react';
import type { McpConnection } from './mcp-server-shared.ts';

export type McpDestructiveAction = 'delete' | 'disconnect' | 'replace-credentials';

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
    const label =
        action === 'delete'
            ? 'Remove'
            : action === 'replace-credentials'
              ? 'Replace credentials'
              : 'Disconnect';
    return (
        <AlertDialog isOpen={action !== null} onOpenChange={onOpenChange}>
            <AlertDialog.Backdrop isDismissable>
                <AlertDialog.Container size="sm">
                    <AlertDialog.Dialog>
                        <AlertDialog.Header>
                            <AlertDialog.Icon status="danger" />
                            <AlertDialog.Heading>
                                {label} {connection.name}
                                {action === 'delete' ? ' from Haus' : ''}?
                            </AlertDialog.Heading>
                        </AlertDialog.Header>
                        <AlertDialog.Body>
                            {action === 'delete'
                                ? 'Removes this connection and its saved credentials from this Haus Server. '
                                : null}
                            {connection.projects.length === 0
                                ? 'No Projects use this connection.'
                                : action === 'replace-credentials'
                                  ? `${projectNames(connection)} keep access and will use the new credentials.`
                                  : `${projectNames(connection)} will lose access to this connection.`}
                        </AlertDialog.Body>
                        <AlertDialog.Footer>
                            <Button slot="close" variant="secondary">
                                Cancel
                            </Button>
                            <Button onPress={onConfirm} slot="close" variant="danger">
                                {label}
                            </Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Dialog>
                </AlertDialog.Container>
            </AlertDialog.Backdrop>
        </AlertDialog>
    );
}

function projectNames(connection: McpConnection) {
    return connection.projects.map((project) => `#${project.name}`).join(', ');
}
