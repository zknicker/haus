import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator } from '@heroui/react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { CopyButton } from '../../../components/copy-button.tsx';
import type { ServerSummary } from '../../../lib/haus-server.tsx';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { DeleteDialog } from '../../../routes/app/delete-dialog.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { SettingsFact, SettingsRowError } from '../layout/settings-text.tsx';
import { AgentSettingsGroup } from './agent-settings-group.tsx';

export function ServerSettings({ server }: { server: ServerSummary }) {
    const navigate = useNavigate();
    const utils = hausTrpc.useUtils();
    const [deleting, setDeleting] = React.useState(false);
    const remove = hausTrpc.server.delete.useMutation({
        onSuccess: async () => {
            setDeleting(false);
            await utils.server.list.invalidate();
            navigate('/s', { replace: true });
        },
    });

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="General" />
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Identity</ItemCardGroup.Title>
                </ItemCardGroup.Header>
                <ItemCardGroup>
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title>Name</ItemCard.Title>
                            <ItemCard.Description>
                                Shown to everyone on this Server.
                            </ItemCard.Description>
                        </ItemCard.Content>
                        <ItemCard.Action>
                            <SettingsFact>{server.displayName}</SettingsFact>
                        </ItemCard.Action>
                    </ItemCard>
                    <Separator />
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title>Address</ItemCard.Title>
                            <ItemCard.Description>
                                Your Server’s permanent name in links.
                            </ItemCard.Description>
                        </ItemCard.Content>
                        <ItemCard.Action>
                            <SettingsFact>{server.slug}</SettingsFact>
                        </ItemCard.Action>
                    </ItemCard>
                    <Separator />
                    <ItemCard>
                        <ItemCard.Content>
                            <ItemCard.Title>Server ID</ItemCard.Title>
                            <ItemCard.Description>For the API and support.</ItemCard.Description>
                        </ItemCard.Content>
                        <ItemCard.Action className="flex items-center gap-1">
                            <SettingsFact className="font-mono">{server.id}</SettingsFact>
                            <CopyButton label="Copy Server ID" value={server.id} />
                        </ItemCard.Action>
                    </ItemCard>
                </ItemCardGroup>
            </ItemCardGroup>
            <AgentSettingsGroup isOwner={server.role === 'owner'} serverId={server.id} />
            {server.role === 'owner' ? (
                <ItemCardGroup variant="transparent">
                    <ItemCardGroup.Header>
                        <ItemCardGroup.Title>Danger</ItemCardGroup.Title>
                    </ItemCardGroup.Header>
                    <ItemCardGroup>
                        <ItemCard>
                            <ItemCard.Content>
                                <ItemCard.Title>Delete this Server</ItemCard.Title>
                                <ItemCard.Description>
                                    Permanently removes the Server and all of its data.
                                </ItemCard.Description>
                                <SettingsRowError>{remove.error?.message}</SettingsRowError>
                            </ItemCard.Content>
                            <ItemCard.Action>
                                <Button
                                    onPress={() => setDeleting(true)}
                                    size="sm"
                                    type="button"
                                    variant="danger-soft"
                                >
                                    Delete
                                </Button>
                            </ItemCard.Action>
                        </ItemCard>
                    </ItemCardGroup>
                    {deleting ? (
                        <DeleteDialog
                            confirmation={server.slug}
                            description="This immediately disables the Server and permanently deletes its Server data. Offline devices do not block deletion."
                            onConfirm={() =>
                                remove.mutate({
                                    confirmation: server.slug,
                                    serverId: server.id,
                                })
                            }
                            onOpenChange={(open) => !open && setDeleting(false)}
                            pending={remove.isPending}
                            title="Delete Server"
                        />
                    ) : null}
                </ItemCardGroup>
            ) : null}
        </SettingsPageColumn>
    );
}
