import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useState } from 'react';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import { useProjects } from '../../../hooks/projects/use-projects.ts';
import { useConnectionDisconnect } from '../../../hooks/servers/use-connection-disconnect.ts';
import { useConnectionPresetAdd } from '../../../hooks/servers/use-connection-preset-add.ts';
import { SettingsRowError } from '../layout/settings-text.tsx';
import { ConnectionSection } from '../mcp/connection-section.tsx';
import { ConnectionTrustDialog, toConnectionView } from '../mcp/connection-view.tsx';
import { ConnectionDestructiveDialog } from '../mcp/mcp-connection-actions.tsx';
import type { ConnectionSignIn } from '../mcp/use-connection-sign-in.ts';
import type { GithubConnectionState } from './github-connection-state.ts';

export function GithubConnectionSection({
    onRetry,
    serverId,
    signIn,
    state,
}: {
    onRetry: () => void;
    serverId: string;
    signIn: ConnectionSignIn;
    state: GithubConnectionState;
}) {
    if (state.kind === 'loading') {
        return null;
    }
    return (
        <ConnectionSection title="Connection">
            <ItemCardGroup>
                {state.kind === 'connected' ? (
                    <ConnectedRow serverId={serverId} signIn={signIn} state={state} />
                ) : (
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title>GitHub</ItemCard.Title>
                            <ItemCard.Description>{setupDescription(state)}</ItemCard.Description>
                            <SettingsRowError>{signIn.retryMessage}</SettingsRowError>
                        </ItemCard.Content>
                        <ItemCard.Action>
                            <SetupButton
                                onRetry={onRetry}
                                serverId={serverId}
                                signIn={signIn}
                                state={state}
                            />
                        </ItemCard.Action>
                    </ItemCard>
                )}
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
            >
                Connect GitHub
            </Button>
        );
    }
    const { connection } = state;
    return (
        <Button
            isPending={signIn.starting || state.kind === 'connecting'}
            onPress={() => signIn.begin(toConnectionView(connection))}
            size="sm"
        >
            Sign in
        </Button>
    );
}

function ConnectedRow({
    serverId,
    signIn,
    state,
}: {
    serverId: string;
    signIn: ConnectionSignIn;
    state: Extract<GithubConnectionState, { kind: 'connected' }>;
}) {
    const projects = useProjects(serverId);
    const disconnect = useConnectionDisconnect(serverId);
    const [confirming, setConfirming] = useState(false);
    const view = toConnectionView(state.connection, projects.data ?? []);
    const account = state.connection.accountLabel ?? 'GitHub';

    return (
        <>
            <ItemCard>
                <EntityAvatar name={account} size="sm" />
                <ItemCard.Content>
                    <ItemCard.Title title={account}>{account}</ItemCard.Title>
                    <SettingsRowError>
                        {disconnect.error?.message ?? signIn.retryMessage}
                    </SettingsRowError>
                </ItemCard.Content>
                <ItemCard.Action>
                    <Dropdown>
                        <Button
                            aria-label="GitHub account actions"
                            isIconOnly
                            isPending={disconnect.isPending || signIn.starting}
                            size="sm"
                            variant="ghost"
                        >
                            <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                        </Button>
                        <Dropdown.Popover placement="bottom end">
                            <Dropdown.Menu>
                                <Dropdown.Item
                                    id="reconnect"
                                    onAction={() => signIn.begin(view)}
                                    textValue="Sign in again"
                                >
                                    <Label>Sign in again</Label>
                                </Dropdown.Item>
                                <Dropdown.Item
                                    id="disconnect"
                                    onAction={() => setConfirming(true)}
                                    textValue="Disconnect"
                                    variant="danger"
                                >
                                    <Label>Disconnect</Label>
                                </Dropdown.Item>
                            </Dropdown.Menu>
                        </Dropdown.Popover>
                    </Dropdown>
                </ItemCard.Action>
            </ItemCard>
            <ConnectionDestructiveDialog
                action={confirming ? 'disconnect' : null}
                connection={view}
                onConfirm={() => {
                    disconnect.mutate({ connectionId: state.connection.id, serverId });
                    setConfirming(false);
                }}
                onOpenChange={(open) => setConfirming(open)}
            />
        </>
    );
}

function setupDescription(
    state: Exclude<GithubConnectionState, { kind: 'connected' | 'loading' }>
) {
    switch (state.kind) {
        case 'error':
            return state.message;
        case 'not-added':
            return 'Not connected';
        case 'signed-out':
            return 'Signed out';
        case 'connecting':
            return 'Finish signing in on GitHub';
    }
}
