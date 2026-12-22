import type { CaptainFolders } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { shown, useInstantWrite } from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { applyCreate, applyDelete, applyMove, applyRename } from './captain-folder-cache.ts';

export function useCaptainFolders(serverId: string) {
    return (
        hausTrpc.captainFolder.list.useQuery(
            { serverId },
            { ...queryPolicy.syncedSnapshot, enabled: serverId !== '' }
        ).data ?? null
    );
}

export function useCaptainFolderActions(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showSaveError);

    return React.useMemo(() => {
        const folder = client.captainFolder;
        const listShown = (change: (folders: CaptainFolders) => CaptainFolders) => [
            shown(hausTrpc.captainFolder.list, { serverId }, change),
        ];
        const save = (
            field: string,
            change: (folders: CaptainFolders) => CaptainFolders,
            send: () => Promise<CaptainFolders>
        ) =>
            void write({
                field,
                record: `captainFolders:${serverId}`,
                saved: (folders) => listShown(() => folders),
                send,
                shows: listShown(change),
            });

        return {
            create: (name: string, agentId?: string) => {
                const pendingId = `pending-${crypto.randomUUID()}`;
                save(
                    pendingId,
                    (folders) => applyCreate(folders, pendingId, name, agentId),
                    () => folder.create.mutate({ agentId, name, serverId })
                );
            },
            move: (agentId: string, folderId: string | null) =>
                save(
                    `home:${agentId}`,
                    (folders) => applyMove(folders, agentId, folderId),
                    () => folder.move.mutate({ agentId, folderId, serverId })
                ),
            remove: (folderId: string) =>
                save(
                    `folder:${folderId}`,
                    (folders) => applyDelete(folders, folderId),
                    () => folder.delete.mutate({ folderId, serverId })
                ),
            rename: (folderId: string, name: string) =>
                save(
                    `name:${folderId}`,
                    (folders) => applyRename(folders, folderId, name),
                    () => folder.rename.mutate({ folderId, name, serverId })
                ),
        };
    }, [client, serverId, write]);
}

export type CaptainFolderActions = ReturnType<typeof useCaptainFolderActions>;
