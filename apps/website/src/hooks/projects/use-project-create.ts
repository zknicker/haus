import { hausTrpc } from '../../lib/haus-server.tsx';

export function useProjectCreate() {
    const { project: projects } = hausTrpc.useUtils();

    return hausTrpc.project.create.useMutation({
        onSuccess: ({ project }) => {
            const { id, serverId } = project;
            projects.list.setData({ serverId }, (listed) =>
                listed?.some((candidate) => candidate.id === id)
                    ? listed
                    : listed && [...listed, project]
            );
            void projects.list.invalidate({ serverId });
        },
    });
}
