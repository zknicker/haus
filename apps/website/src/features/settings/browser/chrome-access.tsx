import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Separator, Switch } from '@heroui/react';
import { Fragment } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import type { HausOutputs, ServerSummary } from '../../../lib/haus-server.tsx';
import { useBrowserCapability } from '../../computers/browser-capability-card.tsx';
import { browserCapabilityView } from '../../computers/browser-capability-model.ts';
import { deviceMark } from '../../computers/device-list-model.ts';
import { computerLabel, computerHealthLabel } from '../../computers/presentation.ts';
import { serverComputerRoute, serverComputersRoute } from '../../servers/server-routes.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';

type Device = HausOutputs['computer']['list'][number];

export function ChromeAccess({ server }: { server: ServerSummary }) {
    const devices = useComputers(server.id);
    const navigate = useNavigate();
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Chrome access</ItemCardGroup.Title>
                <Button
                    size="sm"
                    variant="ghost"
                    onPress={() => navigate(serverComputersRoute(server.slug))}
                >
                    Manage devices
                </Button>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                {devices.data?.map((device, index) => (
                    <Fragment key={device.id}>
                        {index > 0 ? <Separator /> : null}
                        <ItemCard>
                            <ItemCard.Icon>
                                <Icon icon={deviceMark(device)} size={16} />
                            </ItemCard.Icon>
                            <ItemCard.Content>
                                <ItemCard.Title>{computerLabel(device)}</ItemCard.Title>
                            </ItemCard.Content>
                            <ItemCard.Action>
                                {device.health === 'offline' ||
                                device.health === 'update-required' ? (
                                    <span className="text-muted text-sm">
                                        {computerHealthLabel(device.health)}
                                    </span>
                                ) : (
                                    <AccessControl server={server} device={device} />
                                )}
                            </ItemCard.Action>
                        </ItemCard>
                    </Fragment>
                ))}
                {devices.data?.length === 0 ? (
                    <SettingsEmptyRow>No devices attached</SettingsEmptyRow>
                ) : null}
                {devices.isError && !devices.data ? (
                    <SettingsEmptyRow>Couldn’t load devices.</SettingsEmptyRow>
                ) : null}
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

function AccessControl({ server, device }: { server: ServerSummary; device: Device }) {
    const navigate = useNavigate();
    const browser = useBrowserCapability({ serverId: server.id, computerId: device.id });
    const view = browserCapabilityView({ settings: browser.settings });
    if (browser.isLoading) {
        return null;
    }
    if (!view.canEnable && !view.canDisable) {
        return (
            <Button
                size="sm"
                variant="secondary"
                onPress={() => navigate(serverComputerRoute(server.slug, device.id))}
            >
                {browser.settings?.configured || browser.error ? 'Manage' : 'Configure'}
            </Button>
        );
    }
    return (
        <div className="flex items-center gap-2">
            {view.status === 'attention' ? (
                <span className="text-muted text-sm">{view.statusLabel}</span>
            ) : null}
            <Switch
                aria-label={`Chrome access on ${computerLabel(device)}`}
                isDisabled={browser.isSaving}
                isSelected={browser.settings?.enabled ?? false}
                onChange={(enabled) => void browser.onSave({ enabled })}
            >
                <Switch.Content>
                    <Switch.Control>
                        <Switch.Thumb />
                    </Switch.Control>
                </Switch.Content>
            </Switch>
        </div>
    );
}
