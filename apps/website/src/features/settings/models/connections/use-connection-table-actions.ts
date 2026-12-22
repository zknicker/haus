import type { ModelConnection, ModelProvider } from '@haus/api';
import * as React from 'react';
import { useModelConnectionEdits } from '../../../../hooks/servers/use-model-connections.ts';
import type { ConnectionTableActions } from './connection-columns.tsx';
import type { ConnectionAction } from './model-connection-model.ts';

export interface ConnectDialogTarget {
    provider: ModelProvider;
    replacing?: ModelConnection;
}

export function useConnectionTableActions({
    isOwner,
    now,
    serverId,
}: {
    isOwner: boolean;
    now: number;
    serverId: string;
}) {
    const edits = useModelConnectionEdits(serverId);
    const [dialog, setDialog] = React.useState<ConnectDialogTarget | null>(null);
    const [removing, setRemoving] = React.useState<ModelConnection | null>(null);
    const [renaming, setRenaming] = React.useState<ModelConnection | null>(null);
    const actions: ConnectionTableActions = {
        isOwner,
        now,
        onAction: (connection, action) => {
            const run: Record<ConnectionAction, () => void> = {
                'make-default': () => edits.makeDefault(connection.id),
                reconnect: () =>
                    setDialog({ provider: connection.provider, replacing: connection }),
                remove: () => setRemoving(connection),
                rename: () => setRenaming(connection),
                'turn-off': () => edits.setEnabled(connection.id, false),
                'turn-on': () => edits.setEnabled(connection.id, true),
            };
            run[action]();
        },
        onWebSearch: (connection, enabled) => edits.setWebSearch(connection.id, enabled),
    };
    return {
        actions,
        dialog,
        failedEdit: edits.error,
        remove: (connection: ModelConnection) => edits.remove(connection.id),
        removing,
        renaming,
        setDialog,
        setRemoving,
        setRenaming,
    };
}
