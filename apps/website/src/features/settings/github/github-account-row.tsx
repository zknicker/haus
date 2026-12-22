import type { McpConnection } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Dropdown, Label } from '@heroui/react';
import { useState } from 'react';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { useProjects } from '../../../hooks/projects/use-projects.ts';
import { useConnectionDisconnect } from '../../../hooks/servers/use-connection-disconnect.ts';
import { SettingsRowError } from '../layout/settings-text.tsx';
import { toConnectionView } from '../mcp/connection-view.tsx';
import { ConnectionDestructiveDialog } from '../mcp/mcp-connection-actions.tsx';
import type { ConnectionSignIn } from '../mcp/use-connection-sign-in.ts';
import {
    GithubActionsMenu,
    GithubInstallationMenuItems,
    GithubInstallButton,
    type GithubOrgActions,
} from './github-install-actions.tsx';
import type { GithubOrgSection } from './github-org-sections.ts';

export function GithubAccountRow({
    actions,
    canManage,
    connection,
    section,
    serverId,
    signIn,
    title,
}: {
    actions: GithubOrgActions;
    canManage: boolean;
    connection: McpConnection;
    section: GithubOrgSection | null;
    serverId: string;
    signIn: ConnectionSignIn;
    title: string;
}) {
    const projects = useProjects(serverId);
    const disconnect = useConnectionDisconnect(serverId);
    const [confirming, setConfirming] = useState(false);
    const view = toConnectionView(connection, projects.data ?? []);
    const count = section?.repos.length ?? 0;

    return (
        <>
            <ItemCard>
                <EntityAvatar name={title} size="sm" />
                <ItemCard.Content>
                    <ItemCard.Title title={title}>
                        {title}
                        {count > 0 ? (
                            <span className="text-muted ms-2 tabular-nums">
                                <span className="sr-only"> </span>
                                {count}
                            </span>
                        ) : null}
                    </ItemCard.Title>
                    <SettingsRowError>{signIn.retryMessage}</SettingsRowError>
                </ItemCard.Content>
                {canManage ? (
                    <ItemCard.Action className="flex items-center gap-1">
                        <GithubActionsMenu
                            isPending={signIn.starting}
                            label="GitHub account actions"
                        >
                            {section?.install.kind === 'installed' ? (
                                <GithubInstallationMenuItems
                                    installation={section.install.installation}
                                    onUnlink={actions.unlink}
                                />
                            ) : null}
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
                        </GithubActionsMenu>
                        {section ? (
                            <GithubInstallButton
                                actions={actions}
                                connectionId={connection.id}
                                section={section}
                                serverId={serverId}
                            />
                        ) : null}
                    </ItemCard.Action>
                ) : null}
            </ItemCard>
            <ConnectionDestructiveDialog
                action={confirming ? 'disconnect' : null}
                connection={view}
                onConfirm={() => {
                    disconnect(connection.id);
                    setConfirming(false);
                }}
                onOpenChange={(open) => setConfirming(open)}
            />
        </>
    );
}
