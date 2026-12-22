import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import { useConnectionPresetAdd } from '../../../hooks/servers/use-connection-preset-add.ts';
import { SettingsRowError } from '../layout/settings-text.tsx';
import { ConnectionSection } from '../mcp/connection-section.tsx';
import { ConnectionTrustDialog, toConnectionView } from '../mcp/connection-view.tsx';
import type { ConnectionSignIn } from '../mcp/use-connection-sign-in.ts';
import { GithubAccountRow } from './github-account-row.tsx';
import { type GithubConnectionState, githubConnectionRow } from './github-connection-state.ts';
import type { GithubOrgActions } from './github-install-actions.tsx';
import { type GithubOrgSection, githubOrgIssueText } from './github-org-sections.ts';
import { GithubRepoRows } from './github-repo-rows.tsx';

export function GithubConnectionSection({
    actions,
    canManage,
    onRetry,
    section,
    serverId,
    signIn,
    state,
}: {
    actions: GithubOrgActions;
    canManage: boolean;
    onRetry: () => void;
    section: GithubOrgSection | null;
    serverId: string;
    signIn: ConnectionSignIn;
    state: Exclude<GithubConnectionState, { kind: 'loading' }>;
}) {
    const row = githubConnectionRow(state);
    return (
        <ConnectionSection
            description={section ? githubOrgIssueText(section.install, true) : null}
            title="Account"
        >
            <ItemCardGroup>
                {state.kind === 'connected' ? (
                    <GithubAccountRow
                        actions={actions}
                        canManage={canManage}
                        connection={state.connection}
                        section={section}
                        serverId={serverId}
                        signIn={signIn}
                        title={row.title}
                    />
                ) : (
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title>{row.title}</ItemCard.Title>
                            <ItemCard.Description>{row.status}</ItemCard.Description>
                            <SettingsRowError>{signIn.retryMessage}</SettingsRowError>
                        </ItemCard.Content>
                        {canManage || state.kind === 'error' ? (
                            <ItemCard.Action>
                                <SetupButton
                                    onRetry={onRetry}
                                    serverId={serverId}
                                    signIn={signIn}
                                    state={state}
                                />
                            </ItemCard.Action>
                        ) : null}
                    </ItemCard>
                )}
                {section ? (
                    <>
                        <Separator />
                        <GithubRepoRows
                            canManage={canManage}
                            onRemove={actions.removeRepository}
                            section={section}
                        />
                    </>
                ) : null}
            </ItemCardGroup>
            <ConnectionTrustDialog
                onClose={signIn.dismissTrust}
                onConfirm={signIn.confirmTrust}
                request={signIn.trustRequest}
            />
        </ConnectionSection>
    );
}

function SetupButton({
    onRetry,
    serverId,
    signIn,
    state,
}: {
    onRetry: () => void;
    serverId: string;
    signIn: ConnectionSignIn;
    state: Exclude<GithubConnectionState, { kind: 'connected' | 'loading' }>;
}) {
    const addPreset = useConnectionPresetAdd(serverId);
    if (state.kind === 'error') {
        return (
            <Button onPress={onRetry} size="sm" variant="secondary">
                Try again
            </Button>
        );
    }
    if (state.kind === 'not-added') {
        return (
            <Button
                isPending={signIn.starting}
                onPress={() =>
                    signIn.beginCreated(
                        async () =>
                            toConnectionView(
                                await addPreset.mutateAsync({
                                    name: 'GitHub',
                                    preset: 'github',
                                    serverId,
                                })
                            ),
                        () => undefined
                    )
                }
                size="sm"
                variant="secondary"
            >
                Connect
            </Button>
        );
    }
    const { connection } = state;
    return (
        <Button
            isPending={signIn.starting || state.kind === 'connecting'}
            onPress={() => signIn.begin(toConnectionView(connection))}
            size="sm"
            variant="secondary"
        >
            Sign in
        </Button>
    );
}
