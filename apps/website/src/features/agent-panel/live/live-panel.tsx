import type { LiveSurface } from '@haus/api';
import { Button } from '@heroui/react';
import { Cancel01Icon, ComputerIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { cn } from '../../../lib/utils.ts';
import { liveScreenReady } from '../../computers/computer-use-model.ts';
import { LiveSetupDialog } from '../../computers/live-setup-dialog.tsx';
import type { LiveTarget } from './live-state.ts';
import { screenInput } from './screen-input.ts';
import { useLiveScreen } from './use-live-screen.ts';

export function LivePanel({ target, onClose }: { target: LiveTarget; onClose: () => void }) {
    const [surface, setSurface] = React.useState<LiveSurface | null>(
        target.surface === 'browser' ? 'browser' : null
    );
    const [attempt, retry] = React.useReducer((value: number) => value + 1, 0);
    const [setup, setSetup] = React.useState(false);
    const computers = useComputers(target.serverId, { enabled: surface === null });
    if (setup) {
        return (
            <LiveSetupDialog
                computerId={target.computerId}
                serverId={target.serverId}
                onClose={() => {
                    if (surface === 'desktop') {
                        setSurface(null);
                    }
                    setSetup(false);
                }}
            />
        );
    }
    if (surface === null) {
        const device = computers.data?.find((item) => item.id === target.computerId);
        const ready =
            device?.health !== 'offline' &&
            device?.computerUseEnabled &&
            liveScreenReady(device.reportedInventory?.computerUse);
        return (
            <div className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold">{target.name}</h2>
                    <CloseButton onClose={onClose} />
                </div>
                <p className="text-sm">
                    {ready
                        ? 'The entire display will be visible, including other apps and notifications.'
                        : 'Finish setting up Live on this Mac to see other apps and sign-in windows.'}
                </p>
                <div className="flex flex-wrap gap-2">
                    <Button
                        onPress={() => (ready ? setSurface('desktop') : setSetup(true))}
                        size="sm"
                    >
                        {ready ? 'View entire screen' : 'Set up Live'}
                    </Button>
                    <Button onPress={() => setSurface('browser')} size="sm" variant="ghost">
                        Browser tab
                    </Button>
                </div>
            </div>
        );
    }
    return (
        <Viewer
            key={surface + attempt}
            target={target}
            surface={surface}
            onClose={onClose}
            onRetry={retry}
            onSetup={() => setSetup(true)}
            onSwitch={() => setSurface(surface === 'browser' ? null : 'browser')}
        />
    );
}

function CloseButton({ onClose }: { onClose: () => void }) {
    return (
        <Button aria-label="Close live view" isIconOnly onPress={onClose} size="sm" variant="ghost">
            <Icon aria-hidden="true" icon={Cancel01Icon} size={16} />
        </Button>
    );
}

function screenStatus(control: boolean, ready: boolean, surface: LiveSurface, error: string) {
    if (control) {
        return 'You have control · Agent input paused';
    }
    if (ready) {
        return surface === 'browser' ? 'Live · Browser tab' : 'Live · Entire screen';
    }
    return error ? 'Live view unavailable' : 'Connecting…';
}
function ControlFooter({ canSwitch, onSwitch }: { canSwitch: boolean; onSwitch: () => void }) {
    return (
        <>
            {canSwitch ? (
                <Button size="sm" variant="ghost" onPress={onSwitch}>
                    View entire screen
                </Button>
            ) : null}
            <span className="text-muted text-sm">Shift + Esc to give back control</span>
        </>
    );
}

function Viewer({
    target,
    surface,
    onClose,
    onRetry,
    onSetup,
    onSwitch,
}: {
    target: LiveTarget;
    surface: LiveSurface;
    onClose: () => void;
    onRetry: () => void;
    onSetup: () => void;
    onSwitch: () => void;
}) {
    const { canvas, control, ready, error, origin, send } = useLiveScreen(target, surface);
    const [expanded, setExpanded] = React.useState(false);
    const large = expanded || control;
    const overlay = React.useRef<HTMLDialogElement>(null);
    const keyboard = React.useRef<HTMLTextAreaElement>(null);
    const giveBack = () => send({ kind: 'return' });
    React.useLayoutEffect(() => {
        const dialog = overlay.current;
        if (!dialog) {
            return;
        }
        if (large) {
            dialog.showModal();
            if (control) {
                keyboard.current?.focus();
            }
        } else {
            dialog.show();
        }
        return () => dialog.close();
    }, [large, control]);
    return (
        <dialog
            ref={overlay}
            aria-label={'Live view of ' + target.name}
            onCancel={(event) => {
                event.preventDefault();
                if (control) {
                    giveBack();
                } else if (expanded) {
                    setExpanded(false);
                } else {
                    onClose();
                }
            }}
            className={cn(
                'bg-background text-foreground m-0 h-full max-h-none w-full max-w-none flex-col gap-3 border-0 p-3 open:flex',
                large ? 'fixed inset-0' : 'relative'
            )}
        >
            <div className="flex flex-wrap items-center gap-2">
                <Icon aria-hidden="true" icon={ComputerIcon} size={16} />
                <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">{target.name}</h2>
                {control ? (
                    <Button onPress={giveBack} size="sm">
                        Give back to Agent
                    </Button>
                ) : (
                    <>
                        {ready ? (
                            <Button
                                size="sm"
                                variant="ghost"
                                onPress={() => setExpanded(!expanded)}
                            >
                                {expanded ? 'Show in panel' : 'Expand'}
                            </Button>
                        ) : null}
                        <CloseButton onClose={onClose} />
                    </>
                )}
            </div>
            <div className="text-muted flex flex-wrap items-center gap-2 text-sm" role="status">
                {ready ? (
                    <span
                        className={
                            control
                                ? 'bg-accent size-1.5 rounded-full'
                                : 'bg-success size-1.5 rounded-full'
                        }
                    />
                ) : null}
                {screenStatus(control, ready, surface, error)}
            </div>
            {origin ? (
                <span className="text-sm break-all select-text" dir="ltr">
                    {origin}
                </span>
            ) : null}
            <div
                className={cn(
                    'bg-surface relative min-h-0 overflow-hidden rounded-lg',
                    large ? 'flex-1' : 'aspect-video'
                )}
            >
                <canvas
                    ref={canvas}
                    aria-label="Live screen"
                    className="block size-full object-contain"
                />
                {control ? (
                    <textarea
                        {...screenInput(send, canvas)}
                        aria-label="Control the remote screen. Shift Escape to give back control."
                        autoCapitalize="off"
                        autoComplete="off"
                        autoCorrect="off"
                        spellCheck={false}
                        ref={keyboard}
                        className="absolute inset-0 size-full touch-none resize-none opacity-0"
                    />
                ) : null}
                {!ready ? (
                    <div className="bg-surface absolute inset-0 grid place-content-center overflow-auto p-3 text-sm break-words">
                        {error || 'Waiting for the screen…'}
                    </div>
                ) : null}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
                {control ? (
                    <ControlFooter
                        canSwitch={surface === 'browser' && target.desktop}
                        onSwitch={() => {
                            send({ kind: 'switch' });
                            onSwitch();
                        }}
                    />
                ) : (
                    <>
                        {surface === 'desktop' || target.desktop ? (
                            <Button onPress={onSwitch} size="sm" variant="ghost">
                                {surface === 'browser' ? 'View entire screen' : 'View browser tab'}
                            </Button>
                        ) : null}
                        {error ? (
                            <div className="flex gap-2">
                                <Button onPress={onSetup} size="sm" variant="ghost">
                                    Check setup
                                </Button>
                                <Button onPress={onRetry} size="sm" variant="secondary">
                                    Try again
                                </Button>
                            </div>
                        ) : (
                            <Button
                                isDisabled={!ready}
                                onPress={() => send({ kind: 'take' })}
                                size="sm"
                            >
                                Take over
                            </Button>
                        )}
                    </>
                )}
            </div>
        </dialog>
    );
}
