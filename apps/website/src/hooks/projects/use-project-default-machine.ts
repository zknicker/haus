import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { projectShown } from './project-shown.ts';

export function useProjectDefaultMachine(serverId: string, projectId: string) {
    const { client } = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        setMachine: (machine: { id: string; label: string } | null) =>
            void write({
                field: 'defaultMachine',
                record: `project:${projectId}`,
                send: () =>
                    client.project.setDefaultMachine.mutate({
                        computerId: machine?.id ?? null,
                        projectId,
                        serverId,
                    }),
                shows: [
                    projectShown(serverId, projectId, (project) => ({
                        ...project,
                        defaultMachine: machine && {
                            computerId: machine.id,
                            computerName: machine.label,
                        },
                    })),
                ],
            }),
    };
}
