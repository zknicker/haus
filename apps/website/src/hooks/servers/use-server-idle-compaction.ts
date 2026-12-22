import { hausTrpc } from '../../lib/haus-server.tsx';
import { shown, useInstantWrite } from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';
import { showSaveError } from '../../lib/saving-toast.ts';

export function useServerIdleCompaction(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const settings = hausTrpc.server.settings.useQuery({ serverId }, queryPolicy.syncedSnapshot);
    const { write } = useInstantWrite(showSaveError);

    return {
        enabled: settings.data?.idleCompaction ?? null,
        setEnabled: (idleCompaction: boolean) =>
            void write({
                field: 'idleCompaction',
                record: `server:${serverId}`,
                send: () => client.server.setIdleCompaction.mutate({ idleCompaction, serverId }),
                shows: [
                    shown(hausTrpc.server.settings, { serverId }, (current) => ({
                        ...current,
                        idleCompaction,
                    })),
                ],
            }),
    };
}
