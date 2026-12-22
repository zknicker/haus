import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useRepoRemove(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showError);

    return {
        remove: (repository: string) =>
            write({
                field: 'listed',
                record: `repo:${serverId}/${repository}`,
                send: () => client.repo.remove.mutate({ repository, serverId }),
                shows: [
                    shown(hausTrpc.repo.list, { serverId }, (list) => {
                        const repos = removeItem(
                            list.repos,
                            (repo) => repo.repository === repository
                        );
                        return repos === list.repos ? list : { ...list, repos };
                    }),
                ],
            }),
    };
}

function showError(error: Error) {
    toast.danger(error.message);
}
