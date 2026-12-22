import type {
    ModelConnection,
    ModelConnectionAddInput,
    ModelConnectionReplaceCredentialInput,
} from '@haus/api';
import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import {
    changeItem,
    removeItem,
    savedOrThrow,
    shown,
    useInstantWrite,
} from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';

export type ModelCredentialSave =
    | Omit<ModelConnectionAddInput, 'serverId'>
    | Omit<ModelConnectionReplaceCredentialInput, 'serverId'>;

export function useModelConnections(serverId: string, { enabled = true } = {}) {
    return hausTrpc.modelConnections.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, enabled }
    );
}

export function useModelConnectionEdits(serverId: string) {
    const { modelConnections } = hausTrpc.useUtils().client;
    const { error, write } = useInstantWrite('inline');
    const save = (
        field: string,
        send: () => Promise<unknown>,
        change: (connections: ModelConnection[]) => ModelConnection[]
    ) =>
        write({
            field,
            record: `modelConnections:${serverId}`,
            send,
            shows: [
                shown(hausTrpc.modelConnections.list, { serverId }, (read) => ({
                    ...read,
                    connections: withDefaults(change(read.connections)),
                })),
            ],
        });
    const change = (connectionId: string, fields: Partial<ModelConnection>) => {
        return (connections: ModelConnection[]) =>
            changeItem(
                connections,
                ({ id }) => id === connectionId,
                (connection) => ({ ...connection, ...fields })
            );
    };

    return {
        error,
        makeDefault: ({ id: connectionId, provider }: Pick<ModelConnection, 'id' | 'provider'>) =>
            save(
                `default:${provider}`,
                () => modelConnections.makeDefault.mutate({ connectionId, serverId }),
                (connections) => firstOfItsProvider(connections, connectionId)
            ),
        remove: (connectionId: string) =>
            save(
                `connection:${connectionId}`,
                () => modelConnections.remove.mutate({ connectionId, serverId }),
                (connections) => removeItem(connections, ({ id }) => id === connectionId)
            ),
        rename: (connectionId: string, label: string) =>
            savedOrThrow(
                save(
                    `label:${connectionId}`,
                    () => modelConnections.rename.mutate({ connectionId, label, serverId }),
                    change(connectionId, { label })
                )
            ),
        setEnabled: (connectionId: string, enabled: boolean) =>
            save(
                `enabled:${connectionId}`,
                () => modelConnections.setEnabled.mutate({ connectionId, enabled, serverId }),
                change(connectionId, { enabled })
            ),
        setWebSearch: (connectionId: string, webSearch: boolean) =>
            save(
                `webSearch:${connectionId}`,
                () =>
                    modelConnections.setWebSearch.mutate({
                        connectionId,
                        enabled: webSearch,
                        serverId,
                    }),
                change(connectionId, { webSearch })
            ),
    };
}

export function useSaveModelCredential(serverId: string) {
    const utils = hausTrpc.useUtils();
    const [isPending, setPending] = React.useState(false);

    const save = (input: ModelCredentialSave) => {
        setPending(true);
        const saving =
            'connectionId' in input
                ? utils.client.modelConnections.replaceCredential.mutate({ ...input, serverId })
                : utils.client.modelConnections.add.mutate({ ...input, serverId });
        return saving.then(
            (connection) => {
                setPending(false);
                void utils.modelConnections.list.invalidate({ serverId });
                return connection;
            },
            (cause: unknown) => {
                setPending(false);
                throw cause;
            }
        );
    };

    return { isPending, save };
}

function firstOfItsProvider(connections: ModelConnection[], connectionId: string) {
    const target = connections.find(({ id }) => id === connectionId);
    if (!target) {
        return connections;
    }
    const others = connections.filter((connection) => connection !== target);
    const at = others.findIndex(({ provider }) => provider === target.provider);
    return at === -1 ? connections : [...others.slice(0, at), target, ...others.slice(at)];
}

function withDefaults(connections: ModelConnection[]) {
    const inUse = connections.filter(({ enabled }) => enabled);
    return connections.map((connection) => ({
        ...connection,
        isDefault:
            inUse.find(({ provider }) => provider === connection.provider)?.id === connection.id,
    }));
}
