import type { McpConnection } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Alert, Button } from '@heroui/react';
import { useState } from 'react';
import { useGithubBindInstallation } from '../../../hooks/github/use-github-bind-installation.ts';
import { useConnections } from '../../../hooks/servers/use-connections.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { ConnectionSection } from '../mcp/connection-section.tsx';
import { type ConnectionSignIn, useConnectionSignIn } from '../mcp/use-connection-sign-in.ts';
import { GithubConnectionSection } from './github-connection-section.tsx';
import {
    type GithubConnectionState,
    githubConnection,
    githubConnectionState,
} from './github-connection-state.ts';
import { type GithubDialogTargets, GithubDialogs, noDialogTargets } from './github-dialogs.tsx';
import { AddOrganizationButton, type GithubOrgActions } from './github-install-actions.tsx';
import { GithubOrgSectionView } from './github-org-section.tsx';
import { GithubSetupNotice } from './github-setup-notice.tsx';
import { useGithubRepos } from './use-github-repos.ts';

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

    return (
        <SettingsPageColumn>
            <SettingsPageHeader
                action={
                    canManage && state.kind === 'connected' ? (
                        <AddOrganizationButton
                            connectionId={state.connection.id}
                            serverId={serverId}
                        />
                    ) : null
                }
                title="GitHub"
            />
            <GithubSetupNotice />
            {state.kind === 'loading' ? null : (
                <GithubRepos
                    canManage={canManage}
                    connection={connection}
                    onRetry={() => void connections.refetch()}
                    serverId={serverId}
                    signIn={signIn}
                    state={state}
                />
            )}
        </SettingsPageColumn>
    );
}

const nothingRead = { account: null, sections: [], unavailable: false };

function GithubRepos({
    canManage,
    connection,
    onRetry,
    serverId,
    signIn,
    state,
}: {
    canManage: boolean;
    connection: McpConnection | null;
    onRetry: () => void;
    serverId: string;
    signIn: ConnectionSignIn;
    state: Exclude<GithubConnectionState, { kind: 'loading' }>;
}) {
    const github = useGithubRepos({ canManage, connection, serverId });
    const connectionId = connection?.id ?? null;
    const { bind } = useGithubBindInstallation(serverId, connectionId ?? '');
    const [targets, setTargets] = useState<GithubDialogTargets>(noDialogTargets);
    const actions: GithubOrgActions = {
        addRepository: (adding) => setTargets({ ...noDialogTargets, adding }),
        link: async (candidate) => {
            const { login } = candidate.account;
            const outcome = await bind(candidate);
            if (!(outcome.saved && outcome.answer.installation.status === 'active')) {
                setTargets((current) => (current.adding === login ? noDialogTargets : current));
            }
        },
        removeRepository: (removing) => setTargets({ ...noDialogTargets, removing }),
        unlink: (unlinking) => setTargets({ ...noDialogTargets, unlinking }),
    };
    const repos = state.kind === 'error' ? null : github.state;
    if (repos?.kind === 'loading') {
        return null;
    }
    const { account, sections, unavailable } = repos?.kind === 'ready' ? repos : nothingRead;
    const shown = account ? [account, ...sections] : sections;

    return (
        <>
            <GithubConnectionSection
                actions={actions}
                canManage={canManage}
                onRetry={onRetry}
                section={account}
                serverId={serverId}
                signIn={signIn}
                state={state}
            />
            {repos?.kind === 'error' ? (
                <ReposUnavailable message={repos.message} onRetry={github.retry} />
            ) : null}
            {repos?.kind === 'ready' && state.kind === 'connected' && shown.length === 0 ? (
                <ConnectionSection title="Repositories">
                    <ItemCardGroup>
                        <SettingsEmptyRow>
                            Add an organization to choose its repositories.
                        </SettingsEmptyRow>
                    </ItemCardGroup>
                </ConnectionSection>
            ) : null}
            {sections.map((section) => (
                <GithubOrgSectionView
                    actions={actions}
                    canManage={canManage}
                    connectionId={state.kind === 'connected' ? connectionId : null}
                    key={section.owner.toLowerCase()}
                    section={section}
                    serverId={serverId}
                />
            ))}
            {unavailable ? (
                <GithubOutage isRechecking={github.isRechecking} onRecheck={github.recheck} />
            ) : null}
            {canManage ? (
                <GithubDialogs
                    connectionId={connectionId}
                    onClose={() => setTargets(noDialogTargets)}
                    sections={shown}
                    serverId={serverId}
                    targets={targets}
                />
            ) : null}
        </>
    );
}

function GithubOutage({
    isRechecking,
    onRecheck,
}: {
    isRechecking: boolean;
    onRecheck: () => void;
}) {
    return (
        <Alert status="default">
            <Alert.Indicator />
            <Alert.Content>
                <Alert.Title>GitHub didn’t answer.</Alert.Title>
            </Alert.Content>
            <Button isPending={isRechecking} onPress={onRecheck} size="sm" variant="ghost">
                Recheck
            </Button>
        </Alert>
    );
}

function ReposUnavailable({ message, onRetry }: { message: string; onRetry: () => void }) {
    return (
        <ItemCardGroup>
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Repositories unavailable</ItemCard.Title>
                    <ItemCard.Description>{message}</ItemCard.Description>
                </ItemCard.Content>
                <ItemCard.Action>
                    <Button onPress={onRetry} size="sm" variant="secondary">
                        Try again
                    </Button>
                </ItemCard.Action>
            </ItemCard>
        </ItemCardGroup>
    );
}
