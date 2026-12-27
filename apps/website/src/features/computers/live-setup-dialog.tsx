import type { ComputerUseDeviceInput } from '@haus/api';
import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Modal, Separator } from '@heroui/react';
import { useState } from 'react';
import { CodeSnippet } from '../../components/code-snippet.tsx';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { BrowserSettingsControl } from '../settings/browser/browser-settings-card.tsx';
import { useBrowserCapability } from './browser-capability-card.tsx';
import { browserCapabilityView } from './browser-capability-model.ts';
import { supportsComputerUse } from './computer-use-model.ts';
import { LiveScreenSetup } from './live-screen-setup.tsx';
import { LiveSetupItem, LiveReady } from './live-setup-item.tsx';
import { computerLabel } from './presentation.ts';

export function LiveSetupRow({ computerId, serverId }: ComputerUseDeviceInput) {
    const [open, setOpen] = useState(false);
    return (
        <ItemCard>
            <ItemCard.Content>
                <ItemCard.Title>Live view</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    Watch an Agent work and take over to sign in.
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action>
                <Button size="sm" variant="secondary" onPress={() => setOpen(true)}>
                    Check setup
                </Button>
            </ItemCard.Action>
            {open ? (
                <LiveSetupDialog
                    computerId={computerId}
                    serverId={serverId}
                    onClose={() => setOpen(false)}
                />
            ) : null}
        </ItemCard>
    );
}

export function LiveSetupDialog({
    computerId,
    serverId,
    onClose,
}: ComputerUseDeviceInput & { onClose: () => void }) {
    const computers = useComputers(serverId);
    const device = computers.data?.find((computer) => computer.id === computerId);
    return (
        <Modal.Backdrop
            isOpen
            isDismissable
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
        >
            <Modal.Container scroll="inside" size="md">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header className="modal__header--device">
                        <Modal.Heading>Live view</Modal.Heading>
                        {device && device.health !== 'offline' && device.canEnableComputerUse ? (
                            <p>{computerLabel(device)}</p>
                        ) : null}
                    </Modal.Header>
                    <Modal.Body>
                        {!device ? (
                            <p role="status">
                                {computers.isPending
                                    ? 'Checking device…'
                                    : 'This device is unavailable.'}
                            </p>
                        ) : !device.canEnableComputerUse ? (
                            <p>Only the person who added this device can use Live.</p>
                        ) : device.health === 'offline' ? (
                            <p role="status">
                                {computerLabel(device)} is offline. Reconnect it to check setup.
                            </p>
                        ) : (
                            <ItemCardGroup>
                                <LiveBrowserSetup
                                    macName={
                                        supportsComputerUse(device) ? computerLabel(device) : null
                                    }
                                    computerId={computerId}
                                    serverId={serverId}
                                />
                                {supportsComputerUse(device) ? (
                                    <>
                                        <Separator />
                                        <LiveScreenSetup
                                            computerId={computerId}
                                            serverId={serverId}
                                        />
                                    </>
                                ) : null}
                            </ItemCardGroup>
                        )}
                    </Modal.Body>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function LiveBrowserSetup({
    computerId,
    serverId,
    macName,
}: ComputerUseDeviceInput & { macName: string | null }) {
    const browser = useBrowserCapability({ computerId, serverId });
    const { settings } = browser;

    if (browser.isLoading) {
        return <LiveSetupItem surface="browser" description="Checking Chrome…" />;
    }
    if (!settings) {
        return (
            <LiveSetupItem
                surface="browser"
                description={browser.error ?? 'Chrome is unavailable.'}
            >
                <Button size="sm" variant="secondary" onPress={browser.onRefresh}>
                    Retry
                </Button>
            </LiveSetupItem>
        );
    }
    const view = browserCapabilityView({ settings });
    if (view.status === 'ready') {
        return (
            <LiveSetupItem
                surface="browser"
                description="Live shows the Agent’s tab and pop-ups it opens."
            >
                <LiveReady />
            </LiveSetupItem>
        );
    }
    if (macName && !settings.configured && !settings.browsers.length) {
        return (
            <StartChromeGuide
                name={macName}
                onRefresh={browser.onRefresh}
                checking={browser.isRefreshing}
            />
        );
    }
    const unavailable = view.status === 'attention';
    return (
        <BrowserSettingsControl {...browser} settings={settings}>
            {({ openSettingsDialog }) => (
                <LiveSetupItem
                    surface="browser"
                    description={
                        unavailable
                            ? 'The connected browser is unavailable.'
                            : 'Captains can use signed-in accounts.'
                    }
                >
                    <Button
                        size="sm"
                        variant="secondary"
                        aria-label={unavailable ? 'Check Chrome' : 'Connect Chrome'}
                        onPress={() => openSettingsDialog({ enabled: true })}
                    >
                        {unavailable ? 'Review' : 'Connect'}
                    </Button>
                </LiveSetupItem>
            )}
        </BrowserSettingsControl>
    );
}
function StartChromeGuide({
    name,
    onRefresh,
    checking,
}: {
    name: string;
    onRefresh: () => void;
    checking: boolean;
}) {
    return (
        <LiveSetupItem surface="browser" description="No compatible browser found.">
            <Modal>
                <Button variant="secondary" size="sm">
                    Set up Chrome
                </Button>
                <Modal.Backdrop>
                    <Modal.Container size="md" scroll="inside">
                        <Modal.Dialog>
                            <Modal.CloseTrigger />
                            <Modal.Header>
                                <Modal.Heading>Set up Chrome</Modal.Heading>
                                <p>Open the browser your Agents use on {name}, then check again.</p>
                            </Modal.Header>
                            <Modal.Body>
                                <p>
                                    For a separate Chrome profile, run this in Terminal on {name}.
                                    Leave Chrome open.
                                </p>
                                <CodeSnippet
                                    lines={
                                        'open -na "Google Chrome" --args --remote-debugging-port=0 --user-data-dir="$HOME/Library/Application Support/Haus Agent Browser"'
                                    }
                                    wrap
                                />
                            </Modal.Body>
                            <Modal.Footer>
                                <Button isPending={checking} onPress={onRefresh}>
                                    Check again
                                </Button>
                            </Modal.Footer>
                        </Modal.Dialog>
                    </Modal.Container>
                </Modal.Backdrop>
            </Modal>
        </LiveSetupItem>
    );
}
