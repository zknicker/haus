import type { CaptainFolders } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { shown, useInstantWrite } from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';
import { showSaveError } from '../../lib/saving-toast.ts';
import { applyCreate, applyDelete, applyMove, applyRename } from './captain-folder-cache.ts';
import {
    currentFolderId,
    noteFolderSaved,
    pendingFolderId,
    savedFolderId,
} from './captain-folder-ids.ts';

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
        const sendTo = (folderId: string, send: (savedId: string) => Promise<CaptainFolders>) => {
            const savedId = savedFolderId(folderId);
            return savedId ? send(savedId) : folder.list.query({ serverId });
        };

        return {
            create: (name: string, agentId?: string) => {
                const pendingId = pendingFolderId();
                save(
                    pendingId,
                    (folders) => applyCreate(folders, pendingId, name, agentId),
                    async () => {
                        const saved = await folder.create.mutate({ agentId, name, serverId });
                        const made = saved.folders.filter((entry) => entry.name === name).at(-1);
                        if (made) {
                            noteFolderSaved(pendingId, made.id);
                        }
                        return saved;
                    }
                );
            },
            move: (agentId: string, folderId: string | null) => {
                const moveTo = (savedId: string | null) =>
                    folder.move.mutate({ agentId, folderId: savedId, serverId });
                save(
                    `home:${agentId}`,
                    (folders) => applyMove(folders, agentId, folderId && currentFolderId(folderId)),
                    () => (folderId ? sendTo(folderId, moveTo) : moveTo(null))
                );
            },
            remove: (folderId: string) =>
                save(
                    `folder:${folderId}`,
                    (folders) => applyDelete(folders, currentFolderId(folderId)),
                    () =>
                        sendTo(folderId, (savedId) =>
                            folder.delete.mutate({ folderId: savedId, serverId })
                        )
                ),
            rename: (folderId: string, name: string) =>
                save(
                    `name:${folderId}`,
                    (folders) => applyRename(folders, currentFolderId(folderId), name),
                    () =>
                        sendTo(folderId, (savedId) =>
                            folder.rename.mutate({ folderId: savedId, name, serverId })
                        )
                ),
        };
    }, [client, serverId, write]);
}

export type CaptainFolderActions = ReturnType<typeof useCaptainFolderActions>;
