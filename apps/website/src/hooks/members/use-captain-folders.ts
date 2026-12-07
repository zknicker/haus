import type { CaptainFolders } from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import {
    applyCreate,
    applyDelete,
    applyMove,
    applyRename,
    noCaptainFolders,
} from './captain-folder-cache.ts';

export function useCaptainFolders(serverId: string) {
    return (
        hausTrpc.captainFolder.list.useQuery(
            { serverId },
            { ...queryPolicy.syncedSnapshot, enabled: serverId !== '' }
        ).data ?? null
    );
}

export function useCaptainFolderActions(serverId: string) {
    const utils = hausTrpc.useUtils();
    const list = utils.captainFolder.list;
    const input = { serverId };
    const optimistic = {
        onError: (_error: unknown, _variables: unknown, context: Snapshot | undefined) => {
            list.setData(input, context?.previous);
        },
        onSettled: () => list.invalidate(input),
        onSuccess: (folders: CaptainFolders) => list.setData(input, folders),
    };
    const patch = async (change: (folders: CaptainFolders) => CaptainFolders) => {
        await list.cancel(input);
        const previous = list.getData(input);
        list.setData(input, change(previous ?? noCaptainFolders));
        return { previous } satisfies Snapshot;
    };
    const create = hausTrpc.captainFolder.create.useMutation({
        ...optimistic,
        onMutate: ({ agentId, name }) =>
            patch((folders) =>
                applyCreate(folders, `pending-${crypto.randomUUID()}`, name, agentId)
            ),
    }).mutate;
    const rename = hausTrpc.captainFolder.rename.useMutation({
        ...optimistic,
        onMutate: ({ folderId, name }) => patch((folders) => applyRename(folders, folderId, name)),
    }).mutate;
    const remove = hausTrpc.captainFolder.delete.useMutation({
        ...optimistic,
        onMutate: ({ folderId }) => patch((folders) => applyDelete(folders, folderId)),
    }).mutate;
    const move = hausTrpc.captainFolder.move.useMutation({
        ...optimistic,
        onMutate: ({ agentId, folderId }) =>
            patch((folders) => applyMove(folders, agentId, folderId)),
    }).mutate;
    return React.useMemo(
        () => ({
            create: (name: string, agentId?: string) => create({ agentId, name, serverId }),
            move: (agentId: string, folderId: string | null) =>
                move({ agentId, folderId, serverId }),
            remove: (folderId: string) => remove({ folderId, serverId }),
            rename: (folderId: string, name: string) => rename({ folderId, name, serverId }),
        }),
        [create, move, remove, rename, serverId]
    );
}

export type CaptainFolderActions = ReturnType<typeof useCaptainFolderActions>;

interface Snapshot {
    previous: CaptainFolders | undefined;
}
