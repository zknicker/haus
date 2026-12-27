import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, toast } from '@heroui/react';
import * as React from 'react';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { getDesktopBridge } from '../../../lib/desktop-bridge.ts';
import { hausTrpc, type ServerSummary } from '../../../lib/haus-server.tsx';
import { SettingsPageColumn } from '../layout/settings-page-column.tsx';
import { SettingsPageHeader } from '../layout/settings-page-header.tsx';
import { ChromeAccess } from './chrome-access.tsx';
import { SiteRestrictions } from './site-restrictions.tsx';

export function BrowserSettings({ server }: { server: ServerSummary }) {
    const canManage = server.role === 'owner' || server.role === 'admin';
    const browser = getDesktopBridge()?.agentBrowser;
    const utils = hausTrpc.useUtils();
    return (
        <SettingsPageColumn>
            <SettingsPageHeader title="Browser" />
            <SiteRestrictions serverId={server.id} canManage={canManage} />
            {canManage ? <ChromeAccess server={server} /> : null}
            {browser ? (
                <BrowserData
                    clear={async () => {
                        const profiles = await utils.browser.profiles.fetch(
                            { serverId: server.id },
                            { staleTime: 0 }
                        );
                        await browser({ kind: 'clear-profiles', profiles });
                    }}
                />
            ) : null}
        </SettingsPageColumn>
    );
}

function BrowserData({ clear }: { clear: () => Promise<void> }) {
    const [confirm, setConfirm] = React.useState(false);
    const [pending, setPending] = React.useState(false);
    async function remove() {
        setPending(true);
        try {
            await clear();
            toast.success('Browser data cleared');
            setConfirm(false);
        } catch {
            toast.danger('Couldn’t clear browser data');
        } finally {
            setPending(false);
        }
    }
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Haus browser</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                <ItemCard>
                    <ItemCard.Content>
                        <ItemCard.Title>Cookies and site data</ItemCard.Title>
                        <ItemCard.Description>Your sign-ins on this device</ItemCard.Description>
                    </ItemCard.Content>
                    <ItemCard.Action>
                        <Button variant="danger-soft" size="sm" onPress={() => setConfirm(true)}>
                            Clear data
                        </Button>
                    </ItemCard.Action>
                </ItemCard>
            </ItemCardGroup>
            <ConfirmDialog
                heading="Clear browser data?"
                body="This closes your shared tabs and signs you out of sites for all Agents on this Server, on this device."
                confirmLabel="Clear data"
                status="danger"
                isOpen={confirm}
                isPending={pending}
                onOpenChange={setConfirm}
                onConfirm={() => void remove()}
            />
        </ItemCardGroup>
    );
}
