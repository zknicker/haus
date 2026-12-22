import { ItemCardGroup } from '@heroui-pro/react';
import { Dropdown, Label } from '@heroui/react';
import * as React from 'react';
import { AddButton } from '../../../components/ui/add-button.tsx';
import { useServerList } from '../../../hooks/servers/use-server-list.ts';
import type { ServerSummary } from '../../../lib/haus-server.tsx';
import { CreateServerDialog } from '../../servers/create-server-dialog.tsx';
import { JoinServerDialog } from '../../servers/join-server-dialog.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { ServerList } from './server-list.tsx';

export function ServersSettings() {
    const servers = useServerList();

    return <ServersSettingsView servers={servers.data} />;
}

export function ServersSettingsView({ servers }: { servers: ServerSummary[] | undefined }) {
    const [dialog, setDialog] = React.useState<'create' | 'join' | null>(null);

    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Servers" />
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>
                        Joined
                        {servers && servers.length > 0 ? (
                            <span className="text-muted ms-2 tabular-nums">
                                <span className="sr-only"> </span>
                                {servers.length}
                            </span>
                        ) : null}
                    </ItemCardGroup.Title>
                    <AddServerMenu onChoose={setDialog} />
                </ItemCardGroup.Header>
                {servers ? <ServerList servers={servers} /> : null}
            </ItemCardGroup>
            <CreateServerDialog
                isOpen={dialog === 'create'}
                onOpenChange={(isOpen) => setDialog(isOpen ? 'create' : null)}
            />
            <JoinServerDialog
                isOpen={dialog === 'join'}
                onOpenChange={(isOpen) => setDialog(isOpen ? 'join' : null)}
            />
        </SettingsPageColumn>
    );
}

function AddServerMenu({ onChoose }: { onChoose: (dialog: 'create' | 'join') => void }) {
    return (
        <Dropdown>
            <AddButton label="Add Server" />
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu onAction={(key) => onChoose(key === 'join' ? 'join' : 'create')}>
                    <Dropdown.Item id="create" textValue="Create a Server">
                        <Label>Create a Server</Label>
                    </Dropdown.Item>
                    <Dropdown.Item id="join" textValue="Join a Server">
                        <Label>Join a Server</Label>
                    </Dropdown.Item>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
