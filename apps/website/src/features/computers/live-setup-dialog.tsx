import type { ComputerUseDeviceInput } from '@haus/api';
import { ItemCard } from '@heroui-pro/react';
import { Button, Modal, Separator } from '@heroui/react';
import { BrowserIcon, ComputerIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useState } from 'react';
import { CodeSnippet } from '../../components/code-snippet.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useComputers } from '../../hooks/servers/use-computers.ts';
import { BrowserSettingsControl } from '../settings/browser/browser-settings-card.tsx';
import { useBrowserCapability } from './browser-capability-card.tsx';
import { browserCapabilityView } from './browser-capability-model.ts';
import { supportsComputerUse } from './computer-use-model.ts';
import { LiveScreenSetup } from './live-screen-setup.tsx';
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
                    <Modal.Header>
                        <Modal.Heading>
                            Live{device ? ' on ' + computerLabel(device) : ' view'}
                        </Modal.Heading>
                        <p>
                            In chat, open <strong>Live</strong> and choose{' '}
                            <strong>Take over</strong>. When you’re done, choose{' '}
                            <strong>Give back to Agent</strong>.
                        </p>
                    </Modal.Header>
                    <Modal.Body>
                        <div className="flex flex-col gap-4 text-sm">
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
                                <>
                                    <div className="flex gap-3">
                                        <Icon aria-hidden="true" icon={BrowserIcon} size={18} />
                                        <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                                            <h3 className="text-foreground font-semibold">
                                                Chrome tabs
                                            </h3>
                                            <LiveBrowserSetup
                                                macName={
                                                    supportsComputerUse(device)
                                                        ? computerLabel(device)
                                                        : null
                                                }
                                                computerId={computerId}
                                                serverId={serverId}
                                            />
                                        </div>
                                    </div>
                                    {supportsComputerUse(device) ? (
                                        <>
                                            <Separator />
                                            <div className="flex gap-3">
                                                <Icon
                                                    aria-hidden="true"
                                                    icon={ComputerIcon}
                                                    size={18}
                                                />
                                                <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
                                                    <h3 className="text-foreground font-semibold">
                                                        Entire screen{' '}
                                                        <span className="text-muted font-normal">
                                                            · Optional
                                                        </span>
                                                    </h3>
                                                    <LiveScreenSetup
                                                        computerId={computerId}
                                                        serverId={serverId}
                                                    />
                                                </div>
                                            </div>
                                        </>
                                    ) : null}
                                </>
                            )}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <Button slot="close" variant="secondary">
                            Done
                        </Button>
                    </Modal.Footer>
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
        return <p role="status">Checking Chrome…</p>;
    }
    if (!settings) {
        return (
            <>
                <p role="status">{browser.error ?? 'Couldn’t check Chrome on this device.'}</p>
                <Button size="sm" variant="secondary" onPress={browser.onRefresh}>
                    Try again
                </Button>
            </>
        );
    }
    const view = browserCapabilityView({ settings });
    if (view.status === 'ready') {
        return <p role="status">Ready. Live shows just the Agent’s tab when you sign in.</p>;
    }
    if (macName && !settings.configured && settings.browsers.length === 0) {
        return (
            <StartChromeGuide
                name={macName}
                onRefresh={browser.onRefresh}
                checking={browser.isRefreshing}
            />
        );
    }
    return (
        <BrowserSettingsControl {...browser} settings={settings}>
            {({ openSettingsDialog }) => (
                <>
                    <p>
                        {view.status === 'attention'
                            ? 'Chrome is unavailable. Check that the connected browser is running on this device.'
                            : 'Connect a running browser. Captains with access can use its signed-in accounts.'}
                    </p>
                    <Button size="sm" onPress={() => openSettingsDialog({ enabled: true })}>
                        {view.status === 'attention' ? 'Check Chrome' : 'Connect Chrome'}
                    </Button>
                </>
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
    const [show, setShow] = useState(false);
    return (
        <>
            <p>
                No compatible browser found. Start the Chrome profile your Agents use on {name},
                then check again.
            </p>
            {show ? (
                <>
                    <p>
                        To start a separate profile with automation enabled, run this in Terminal on{' '}
                        {name}. Keep Chrome open.
                    </p>
                    <CodeSnippet
                        className="w-full"
                        lines={
                            'open -na "Google Chrome" --args --remote-debugging-port=0 --user-data-dir="$HOME/Library/Application Support/Haus Agent Browser"'
                        }
                        wrap
                    />
                </>
            ) : null}
            <div className="flex flex-wrap gap-2">
                <Button isPending={checking} onPress={onRefresh} size="sm" variant="secondary">
                    Check Chrome
                </Button>
                <Button
                    aria-expanded={show}
                    onPress={() => setShow(!show)}
                    size="sm"
                    variant="ghost"
                >
                    {show ? 'Hide steps' : 'First time?'}
                </Button>
            </div>
        </>
    );
}
