import type { McpConnection } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';

export function useConnectionDisconnect(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showSaveError);

    return (connectionId: string) => {
        const connectionShown = (change: (connection: McpConnection) => McpConnection) => [
            shown(hausTrpc.mcp.list, { serverId }, (connections) =>
                changeItem(connections, ({ id }) => id === connectionId, change)
            ),
        ];
        void write({
            field: 'connected',
            record: `connection:${connectionId}`,
            send: () => client.mcp.disconnect.mutate({ connectionId, serverId }),
            saved: (connection) => connectionShown(() => connection),
            shows: connectionShown((connection) => ({
                ...connection,
                accountLabel: null,
                connected: false,
                grants: [],
                summary: null,
                tools: [],
            })),
        });
    };
}
