import type { Project, ProjectUpdateInput } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { projectShown } from './project-shown.ts';

type ProjectChange = Omit<ProjectUpdateInput, 'projectId' | 'serverId'>;

export function useProjectUpdate({ id: projectId, serverId }: Pick<Project, 'id' | 'serverId'>) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        update: (change: ProjectChange) =>
            savedOrThrow(
                write({
                    field: Object.keys(change).join(),
                    record: `project:${projectId}`,
                    send: () => client.project.update.mutate({ ...change, projectId, serverId }),
                    shows: [
                        projectShown(serverId, projectId, (project) => ({ ...project, ...change })),
                    ],
                })
            ),
    };
}
