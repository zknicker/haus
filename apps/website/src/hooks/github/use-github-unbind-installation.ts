import type { GithubInstallation } from '@haus/api';
import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useGithubUnbindInstallation(serverId: string, connectionId: string) {
    const utils = hausTrpc.useUtils();
    const { write } = useInstantWrite(showError);
    const connection = { connectionId, serverId };

    return {
        unbind: async ({
            account,
            githubInstallationId,
            id,
            repositorySelection,
        }: GithubInstallation) => {
            const isIt = (entry: { githubInstallationId: number }) =>
                entry.githubInstallationId === githubInstallationId;
            const outcome = await write({
                field: 'linked',
                record: `github-installation:${githubInstallationId}`,
                send: () =>
                    utils.client.github.unbindInstallation.mutate({ installationId: id, serverId }),
                shows: [
                    shown(hausTrpc.github.installations, connection, (installations) =>
                        removeItem(installations, isIt)
                    ),
                    shown(hausTrpc.github.installCandidates, connection, (candidates) =>
                        candidates.some(isIt)
                            ? candidates
                            : [
                                  ...candidates,
                                  { account, githubInstallationId, repositorySelection },
                              ]
                    ),
                ],
            });
            if (outcome.saved) {
                void utils.trigger.list.invalidate({ serverId });
            }
        },
    };
}

function showError(error: Error) {
    toast.danger('Could not remove the installation', { description: error.message });
}
