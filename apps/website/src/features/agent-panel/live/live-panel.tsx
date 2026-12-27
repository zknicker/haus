import type { LiveSurface } from '@haus/api';
import { Button, Toolbar } from '@heroui/react';
import { BrowserIcon, ComputerIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroup } from '../../../components/ui/tooltip-group.tsx';
import { cn } from '../../../lib/utils.ts';
import { LiveSetupDialog } from '../../computers/live-setup-dialog.tsx';
import { LiveDialog, LiveDialogBar, LiveExpandButton } from './live-dialog.tsx';
import { LiveStage } from './live-stage.tsx';
import type { LiveTarget } from './live-state.ts';
import { LiveCloseButton, DesktopAction, ScreenStatus } from './live-viewer-controls.tsx';
import { useLiveScreen } from './use-live-screen.ts';

interface View {
    surface: LiveSurface;
    takeOnOpen: boolean;
}

export function LivePanel({ target, onClose }: { target: LiveTarget; onClose: () => void }) {
    const [view, setView] = React.useState<View | null>(
        target.surface === 'browser' ? { surface: 'browser', takeOnOpen: false } : null
    );
    const [attempt, retry] = React.useReducer((value: number) => value + 1, 0);
    const [setup, setSetup] = React.useState(false);
    const [expanded, setExpanded] = React.useState(false);
    if (setup) {
        return (
            <LiveSetupDialog
                computerId={target.computerId}
                serverId={target.serverId}
                onClose={() => {
                    setView(
                        view?.surface === 'browser'
                            ? { surface: 'browser', takeOnOpen: false }
                            : null
                    );
                    setSetup(false);
                }}
            />
        );
    }
    if (!view) {
        return (
            <div className="flex flex-col gap-3 p-4">
                <div className="flex items-center justify-between">
                    <h2 className="font-semibold">{target.name}</h2>
                    <LiveCloseButton onClose={onClose} />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <DesktopAction
                        target={target}
                        onView={() => setView({ surface: 'desktop', takeOnOpen: false })}
                        onSetup={() => setSetup(true)}
                    />
                    <Button
                        onPress={() => setView({ surface: 'browser', takeOnOpen: false })}
                        size="sm"
                        variant="ghost"
                    >
                        Browser tab
                    </Button>
                </div>
            </div>
        );
    }
    return (
        <Viewer
            key={view.surface + attempt}
            target={target}
            view={view}
            onClose={onClose}
            onRetry={() => {
                setView({ surface: view.surface, takeOnOpen: false });
                retry();
            }}
            onSetup={() => setSetup(true)}
            expanded={expanded}
            onExpandedChange={setExpanded}
            onSwitch={setView}
        />
    );
}

function Viewer({
    target,
    view: { surface, takeOnOpen },
    onClose,
    onRetry,
    onSetup,
    onSwitch,
    expanded,
    onExpandedChange,
}: {
    target: LiveTarget;
    view: View;
    onClose: () => void;
    onRetry: () => void;
    onSetup: () => void;
    onSwitch: (view: View) => void;
    expanded: boolean;
    onExpandedChange: (expanded: boolean) => void;
}) {
    const { canvas, control, ready, error, origin, send } = useLiveScreen(target, surface);
    const pendingTake = React.useRef(takeOnOpen);
    React.useEffect(() => {
        if (ready && pendingTake.current) {
            pendingTake.current = false;
            send({ kind: 'take' });
        }
    }, [ready, send]);
    const large = expanded || control;
    const keyboard = React.useRef<HTMLTextAreaElement>(null);
    const giveBack = () => send({ kind: 'return' });
    function leaveView() {
        if (control) {
            send({ kind: 'switch' });
            onExpandedChange(true);
        }
    }
    function switchView() {
        leaveView();
        onSwitch({ surface: surface === 'browser' ? 'desktop' : 'browser', takeOnOpen: control });
    }
    React.useEffect(() => {
        if (control) {
            keyboard.current?.focus();
        }
    }, [control]);
    return (
        <LiveDialog
            label={'Live view of ' + target.name}
            large={large}
            onCancel={() => {
                if (control) {
                    giveBack();
                } else if (expanded) {
                    onExpandedChange(false);
                } else {
                    onClose();
                }
            }}
        >
            <LiveDialogBar icon={ComputerIcon} title={target.name}>
                {control ? (
                    <Button onPress={giveBack} size="sm">
                        Give back to Agent
                    </Button>
                ) : (
                    <TooltipGroup placement="bottom">
                        <Toolbar aria-label="Live view controls">
                            {ready || expanded ? (
                                <LiveExpandButton expanded={expanded} onChange={onExpandedChange} />
                            ) : null}
                            <LiveCloseButton onClose={onClose} />
                        </Toolbar>
                    </TooltipGroup>
                )}
            </LiveDialogBar>
            <ScreenStatus
                control={control}
                ready={ready}
                origin={origin}
                surface={surface}
                waiting={target.phase === 'request'}
            />
            <LiveStage
                canvas={canvas}
                className={cn(
                    'rounded-lg',
                    large ? 'flex-1' : ready ? 'flex flex-col' : 'aspect-video'
                )}
                control={control}
                error={error}
                inputLabel="Control the remote screen. Shift Escape to give back control."
                keyboard={keyboard}
                ready={ready}
                send={send}
            />
            <div className="flex flex-wrap items-center justify-between gap-3">
                {surface === 'desktop' ? (
                    <Button onPress={switchView} size="sm" variant="ghost">
                        <Icon icon={BrowserIcon} size={16} />
                        {control ? 'Control browser tab' : 'View browser tab'}
                    </Button>
                ) : target.desktop ? (
                    <DesktopAction
                        target={target}
                        control={control}
                        onView={switchView}
                        onSetup={() => {
                            leaveView();
                            onSetup();
                        }}
                    />
                ) : null}
                {control ? (
                    <span className="text-muted ms-auto hidden text-sm pointer-fine:inline">
                        Shift + Esc to give back control
                    </span>
                ) : error ? (
                    <div className="ms-auto flex gap-2">
                        <Button onPress={onSetup} size="sm" variant="ghost">
                            Check setup
                        </Button>
                        <Button onPress={onRetry} size="sm" variant="secondary">
                            Try again
                        </Button>
                    </div>
                ) : (
                    <Button
                        className="ms-auto self-start"
                        isDisabled={!ready}
                        onPress={() => send({ kind: 'take' })}
                        size="sm"
                    >
                        Take over
                    </Button>
                )}
            </div>
        </LiveDialog>
    );
}
