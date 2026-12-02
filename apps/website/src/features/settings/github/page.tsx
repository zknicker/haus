import type { GithubInstallation, McpConnection } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Alert, Button } from '@heroui/react';
import { useState } from 'react';
import { useGithubInstallations } from '../../../hooks/github/use-github-installations.ts';
import { useRepos } from '../../../hooks/repos/use-repos.ts';
import { useConnections } from '../../../hooks/servers/use-connections.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { ConnectionSection } from '../mcp/connection-section.tsx';
import { useConnectionSignIn } from '../mcp/use-connection-sign-in.ts';
import { AddRepoDialog } from '../repos/add-repo-dialog.tsx';
import { RepoRemoveDialog } from '../repos/repo-remove-dialog.tsx';
import { GithubAddOrganization } from './github-add-organization.tsx';
import { GithubConnectionSection } from './github-connection-section.tsx';
import { githubConnection, githubConnectionState } from './github-connection-state.ts';
import { GithubOrgSectionView } from './github-org-section.tsx';
import { githubReposState } from './github-org-sections.ts';
import { GithubSetupNotice } from './github-setup-notice.tsx';
import { GithubUnlinkDialog } from './github-unlink-dialog.tsx';

export function GithubSettings({ canManage, serverId }: { canManage: boolean; serverId: string }) {
    const connections = useConnections(serverId);
    const connection = connections.data ? githubConnection(connections.data) : null;
    const signIn = useConnectionSignIn({
        connected: connection?.connected ?? false,
        connectionId: connection?.id ?? '',
        serverId,
    });
    const state = githubConnectionState({
        connecting: signIn.connecting,
        connections: connections.data,
        error: connections.error,
    });
    const signedIn = state.kind === 'connected' ? state.connection : null;

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="GitHub" />
            <GithubSetupNotice />
            <GithubConnectionSection
                action={
                    canManage && signedIn ? (
                        <GithubAddOrganization connectionId={signedIn.id} serverId={serverId} />
                    ) : null
                }
                canManage={canManage}
                onRetry={() => void connections.refetch()}
                serverId={serverId}
                signIn={signIn}
                state={state}
            />
            {connections.data ? (
                <GithubRepos connection={connection} serverId={serverId} signedIn={signedIn} />
            ) : null}
        </SettingsPageColumn>
    );
}

function GithubRepos({
    connection,
    serverId,
    signedIn,
}: {
    connection: McpConnection | null;
    serverId: string;
    signedIn: McpConnection | null;
}) {
    const repos = useRepos(serverId);
    const installations = useGithubInstallations(serverId, connection?.id ?? null);
    const state = githubReposState({
        error: repos.error ?? installations.error,
        installations: connection ? installations.data : [],
        list: repos.data,
    });
    const [adding, setAdding] = useState<string | null>(null);
    const [removing, setRemoving] = useState<string | null>(null);
    const [unlinking, setUnlinking] = useState<GithubInstallation | null>(null);

    if (state.kind === 'loading') {
        return null;
    }
    if (state.kind === 'error') {
        return (
            <ItemCardGroup>
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Title>Repositories unavailable</ItemCard.Title>
                        <ItemCard.Description>{state.message}</ItemCard.Description>
                    </ItemCard.Content>
                    <ItemCard.Action>
                        <Button
                            onPress={() => {
                                void repos.refetch();
                                void installations.refetch();
                            }}
                            size="sm"
                            variant="secondary"
                        >
                            Try again
                        </Button>
                    </ItemCard.Action>
                </ItemCard>
            </ItemCardGroup>
        );
    }

    return (
        <>
            {state.unavailable ? (
                <Alert status="default">
                    <Alert.Indicator />
                    <Alert.Content>
                        <Alert.Title>GitHub didn’t answer.</Alert.Title>
                    </Alert.Content>
                    <Button
                        isPending={repos.isFetching}
                        onPress={() => void repos.refetch()}
                        size="sm"
                        variant="ghost"
                    >
                        Recheck
                    </Button>
                </Alert>
            ) : null}
            {state.sections.length === 0 && signedIn ? (
                <ConnectionSection title="Repositories">
                    <ItemCardGroup>
                        <SettingsEmptyRow>
                            Add an organization to choose its repositories.
                        </SettingsEmptyRow>
                    </ItemCardGroup>
                </ConnectionSection>
            ) : null}
            {state.sections.map((section) => (
                <GithubOrgSectionView
                    actions={{
                        addRepository: setAdding,
                        removeRepository: setRemoving,
                        unlink: setUnlinking,
                    }}
                    canManage={state.canManage}
                    connectionId={signedIn?.id ?? null}
                    key={`${section.kind}:${section.owner}`}
                    section={section}
                    serverId={serverId}
                />
            ))}
            <AddRepoDialog onClose={() => setAdding(null)} owner={adding} serverId={serverId} />
            <RepoRemoveDialog
                onClose={() => setRemoving(null)}
                repository={removing}
                serverId={serverId}
            />
            {connection ? (
                <GithubUnlinkDialog
                    connectionId={connection.id}
                    installation={unlinking}
                    onClose={() => setUnlinking(null)}
                    serverId={serverId}
                />
            ) : null}
        </>
    );
}
