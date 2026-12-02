import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Dropdown, Label } from '@heroui/react';
import { MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import { type ReactNode, useState } from 'react';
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
import { type GithubConnectionState, githubConnectionRow } from './github-connection-state.ts';

export function GithubConnectionSection({
    action,
    canManage,
    onRetry,
    serverId,
    signIn,
    state,
}: {
    action: ReactNode;
    canManage: boolean;
    onRetry: () => void;
    serverId: string;
    signIn: ConnectionSignIn;
    state: GithubConnectionState;
}) {
    if (state.kind === 'loading') {
        return null;
    }
    const row = githubConnectionRow(state);
    return (
        <ConnectionSection action={action} title="Account">
            <ItemCardGroup>
                {state.kind === 'connected' ? (
                    <ConnectedRow
                        canManage={canManage}
                        serverId={serverId}
                        signIn={signIn}
                        state={state}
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

function ConnectedRow({
    canManage,
    serverId,
    signIn,
    state,
}: {
    canManage: boolean;
    serverId: string;
    signIn: ConnectionSignIn;
    state: Extract<GithubConnectionState, { kind: 'connected' }>;
}) {
    const projects = useProjects(serverId);
    const disconnect = useConnectionDisconnect(serverId);
    const [confirming, setConfirming] = useState(false);
    const view = toConnectionView(state.connection, projects.data ?? []);
    const row = githubConnectionRow(state);

    return (
        <>
            <ItemCard>
                <EntityAvatar name={row.title} size="sm" />
                <ItemCard.Content>
                    <ItemCard.Title title={row.title}>{row.title}</ItemCard.Title>
                    <SettingsRowError>
                        {disconnect.error?.message ?? signIn.retryMessage}
                    </SettingsRowError>
                </ItemCard.Content>
                {canManage ? (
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
                                        textValue="Disconnect GitHub"
                                        variant="danger"
                                    >
                                        <Label>Disconnect GitHub</Label>
                                    </Dropdown.Item>
                                </Dropdown.Menu>
                            </Dropdown.Popover>
                        </Dropdown>
                    </ItemCard.Action>
                ) : null}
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
