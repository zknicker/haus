import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useProjectConnection(serverId: string, projectId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        setConnection: (connectionId: string, enabled: boolean) =>
            void write({
                field: `project:${projectId}`,
                record: `connection:${connectionId}`,
                send: () =>
                    client.project.setConnection.mutate({
                        connectionId,
                        enabled,
                        projectId,
                        serverId,
                    }),
                shows: [
                    shown(hausTrpc.mcp.list, { serverId }, (connections) =>
                        changeItem(
                            connections,
                            ({ id }) => id === connectionId,
                            (connection) => {
                                const others = connection.grants.filter(
                                    (grant) => grant.projectId !== projectId
                                );
                                return {
                                    ...connection,
                                    grants: enabled
                                        ? [...others, { connectionId, projectId }]
                                        : others,
                                };
                            }
                        )
                    ),
                ],
            }),
    };
}
