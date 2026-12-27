import type { Project } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { projectShown } from './project-shown.ts';

export function useProjectArchived() {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite('inline');

    return ({ id: projectId, serverId }: Pick<Project, 'id' | 'serverId'>, archived: boolean) =>
        write({
            field: 'archived',
            record: `project:${projectId}`,
            send: () =>
                archived
                    ? client.project.archive.mutate({ projectId, serverId })
                    : client.project.unarchive.mutate({ projectId, serverId }),
            shows: [
                projectShown(serverId, projectId, (project) => ({
                    ...project,
                    archivedAt: archived ? new Date().toISOString() : null,
                })),
            ],
        });
}

export function useProjectDelete() {
    const utils = hausTrpc.useUtils();

    return hausTrpc.project.delete.useMutation({
        onSettled: async (_receipt, _error, { serverId }) => {
            await Promise.all([
                utils.project.list.invalidate({ serverId }),
                utils.chat.search.invalidate({ serverId }),
                utils.claim.list.invalidate({ serverId }, { refetchType: 'all' }),
                utils.issue.list.invalidate({ serverId }),
            ]);
        },
    });
}
