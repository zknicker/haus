import type { LiveSurface } from '@haus/api';
import { Button, CloseButton, Description, Dropdown, Header, Label, Tooltip } from '@heroui/react';
import { ArrowDown01Icon, BrowserIcon, ComputerIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { liveScreenReady } from '../../computers/computer-use-model.ts';
import type { LiveTarget } from './live-state.ts';

export function LiveCloseButton({ onClose }: { onClose: () => void }) {
    return (
        <Tooltip>
            <CloseButton aria-label="Close live view" onPress={onClose} />
            <TooltipGroupContent>Close live view</TooltipGroupContent>
        </Tooltip>
    );
}

function useDesktopAccess(target: LiveTarget) {
    const computers = useComputers(target.serverId, { enabled: target.desktop });
    const device = computers.data?.find((item) => item.id === target.computerId);
    if (computers.isPending && target.desktop) {
        return 'checking';
    }
    return device?.health !== 'offline' &&
        device?.computerUseEnabled &&
        liveScreenReady(device.reportedInventory?.computerUse)
        ? 'ready'
        : 'setup';
}

interface Actions {
    target: LiveTarget;
    onSetup: () => void;
    onSwitch: () => void;
}

export function DesktopInvitation({ target, onSetup, onSwitch }: Actions) {
    const access = useDesktopAccess(target);
    return (
        <div className="bg-surface-secondary flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-auto rounded-xl p-4 text-center">
            <Icon icon={ComputerIcon} size={24} />
            <div className="flex flex-col gap-1">
                <h2 className="text-sm font-semibold">{target.name}</h2>
                <p className="text-muted text-sm">
                    {access === 'setup'
                        ? 'Allow screen access on this Mac.'
                        : 'You’ll see all open apps and notifications.'}
                </p>
            </div>
            <Button
                isDisabled={access === 'checking'}
                onPress={access === 'ready' ? onSwitch : onSetup}
                size="sm"
            >
                {access === 'setup' ? 'Set up Live' : 'View entire screen'}
            </Button>
        </div>
    );
}

export function LiveViewMenu({
    target,
    surface,
    origin,
    control,
    onSwitch,
    onSetup,
}: Actions & {
    surface: LiveSurface;
    origin: string;
    control: boolean;
}) {
    const access = useDesktopAccess(target);
    const desktop = surface === 'desktop';
    const title = desktop ? 'Entire screen' : origin || 'Browser tab';
    const current = (
        <>
            <Icon aria-hidden="true" icon={desktop ? ComputerIcon : BrowserIcon} size={16} />
            <span className="truncate" dir="ltr" title={title}>
                {title}
            </span>
        </>
    );
    if (!desktop && !target.desktop) {
        return <h2 className="flex min-w-0 items-center gap-2 text-sm font-medium">{current}</h2>;
    }
    return (
        <Dropdown>
            <Button
                size="sm"
                variant="ghost"
                className="min-w-0"
                aria-label={'Live view options, ' + title}
            >
                {current}
                <Icon aria-hidden="true" icon={ArrowDown01Icon} size={14} />
            </Button>
            <Dropdown.Popover placement="bottom start">
                <Dropdown.Menu
                    aria-label="Live view"
                    disallowEmptySelection
                    selectionMode="single"
                    selectedKeys={[surface]}
                    onAction={(key) => {
                        if (key === surface) {
                            return;
                        }
                        if (key === 'desktop' && access !== 'ready') {
                            onSetup();
                        } else {
                            onSwitch();
                        }
                    }}
                >
                    <Dropdown.Section>
                        <Header>{target.name}</Header>
                        <Dropdown.Item id="browser" textValue="Browser tab">
                            <Icon icon={BrowserIcon} size={16} />
                            <Label>Browser tab</Label>
                            <Description>Includes pop-ups from this tab</Description>
                            <Dropdown.ItemIndicator />
                        </Dropdown.Item>
                        <Dropdown.Item
                            id="desktop"
                            textValue="Entire screen"
                            isDisabled={access === 'checking'}
                        >
                            <Icon icon={ComputerIcon} size={16} />
                            <Label>
                                {access === 'setup' && !desktop
                                    ? 'Set up screen access'
                                    : 'Entire screen'}
                            </Label>
                            <Description>
                                {control
                                    ? 'Control all apps on this Mac'
                                    : 'Shows all apps and notifications'}
                            </Description>
                            <Dropdown.ItemIndicator />
                        </Dropdown.Item>
                    </Dropdown.Section>
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
