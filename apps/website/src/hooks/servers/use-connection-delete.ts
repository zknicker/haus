import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';
import { showSaveError } from '../../lib/saving-toast.ts';

export function useConnectionDelete(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showSaveError);

    return (connectionId: string) =>
        void write({
            field: 'removed',
            record: `connection:${connectionId}`,
            send: () => client.mcp.delete.mutate({ connectionId, serverId }),
            shows: [
                shown(hausTrpc.mcp.list, { serverId }, (connections) =>
                    removeItem(connections, ({ id }) => id === connectionId)
                ),
            ],
        });
}
