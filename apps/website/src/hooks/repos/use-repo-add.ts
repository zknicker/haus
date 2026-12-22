import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useRepoAdd(serverId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showError);

    return {
        add: (repository: string) =>
            write({
                field: 'listed',
                record: `repo:${serverId}/${repository}`,
                send: () => client.repo.add.mutate({ repository, serverId }),
                shows: [
                    shown(hausTrpc.repo.list, { serverId }, (list) =>
                        list.repos.some((repo) => repo.repository === repository)
                            ? list
                            : {
                                  ...list,
                                  repos: [...list.repos, { devices: [], repository }].sort(
                                      (left, right) =>
                                          left.repository.localeCompare(right.repository)
                                  ),
                              }
                    ),
                ],
            }),
    };
}

function showError(error: Error) {
    toast.danger(error.message);
}
