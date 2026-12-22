import type { GithubInstallation, GithubInstallCandidate } from '@haus/api';
import { toast } from '@heroui/react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { removeItem, shown, useInstantWrite } from '../../lib/instant-write.ts';

export function useGithubBindInstallation(serverId: string, connectionId: string) {
    const { client } = hausTrpc.useUtils();
    const { write } = useInstantWrite(showError);
    const connection = { connectionId, serverId };

    return {
        bind: (candidate: GithubInstallCandidate) => {
            const { githubInstallationId } = candidate;
            const isIt = (entry: { githubInstallationId: number }) =>
                entry.githubInstallationId === githubInstallationId;
            const offered = shown(hausTrpc.github.installCandidates, connection, (candidates) =>
                removeItem(candidates, isIt)
            );
            return write({
                field: 'linked',
                record: `github-installation:${githubInstallationId}`,
                saved: ({ installation }) => [
                    offered,
                    shown(hausTrpc.github.installations, connection, (installations) => [
                        ...removeItem(installations, isIt),
                        installation,
                    ]),
                ],
                send: () =>
                    client.github.bindInstallation.mutate({ ...connection, githubInstallationId }),
                shows: [
                    offered,
                    shown(hausTrpc.github.installations, connection, (installations) =>
                        installations.some(isIt)
                            ? installations
                            : [...installations, linkingInstallation(candidate)]
                    ),
                ],
            });
        },
    };
}

function linkingInstallation(candidate: GithubInstallCandidate) {
    const now = new Date().toISOString();
    return {
        accessibleRepositoryCount: 0,
        accessSyncedAt: null,
        account: candidate.account,
        connectionId: null,
        createdAt: now,
        githubInstallationId: candidate.githubInstallationId,
        id: `linking-${candidate.githubInstallationId}`,
        permissions: {},
        removedAt: null,
        repositorySelection: candidate.repositorySelection,
        status: 'active',
        updatedAt: now,
    } satisfies GithubInstallation;
}

function showError(error: Error) {
    toast.danger('Could not add the installation', { description: error.message });
}
