import type { LiveSurface } from '@haus/api';
import { Button, Kbd, Toolbar, Tooltip } from '@heroui/react';
import * as React from 'react';
import { TooltipGroup } from '../../../components/ui/tooltip-group.tsx';
import { LiveSetupDialog } from '../../computers/live-setup-dialog.tsx';
import { LiveDialog, LiveExpandButton } from './live-dialog.tsx';
import { useLiveResize } from './live-size.ts';
import { LiveStage } from './live-stage.tsx';
import type { LiveTarget } from './live-state.ts';
import { LiveCloseButton, DesktopInvitation, LiveViewMenu } from './live-viewer-controls.tsx';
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
            <LiveDialog label={'Live view of ' + target.name} large={false} onCancel={onClose}>
                <div className="live-dialog-bar">
                    <Button
                        onPress={() => setView({ surface: 'browser', takeOnOpen: false })}
                        size="sm"
                        variant="ghost"
                    >
                        View browser tab
                    </Button>
                    <div className="ms-auto">
                        <LiveCloseButton onClose={onClose} />
                    </div>
                </div>
                <DesktopInvitation
                    target={target}
                    onSwitch={() => setView({ surface: 'desktop', takeOnOpen: false })}
                    onSetup={() => setSetup(true)}
                />
            </LiveDialog>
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
    useLiveResize(canvas, send, control && surface === 'browser' ? 'control' : null);
    const pendingTake = React.useRef(takeOnOpen);
    React.useEffect(() => {
        if (ready && pendingTake.current) {
            pendingTake.current = false;
            send({ kind: 'take' });
        }
    }, [ready, send]);
    const keyboard = React.useRef<HTMLTextAreaElement>(null);
    const giveBack = () => send({ kind: 'return' });
    function leaveView() {
        if (control) {
            send({ kind: 'switch' });
        }
    }
    function switchView() {
        leaveView();
        onSwitch({ surface: surface === 'browser' ? 'desktop' : 'browser', takeOnOpen: control });
    }
    React.useEffect(() => {
        if (control) {
            keyboard.current?.focus({ preventScroll: !expanded });
        }
    }, [control, expanded]);
    return (
        <LiveDialog
            label={'Live view of ' + target.name}
            large={expanded}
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
            <div className="live-dialog-bar" data-window-drag-region="">
                <LiveViewMenu
                    target={target}
                    surface={surface}
                    origin={origin}
                    control={control}
                    onSwitch={switchView}
                    onSetup={() => {
                        leaveView();
                        onSetup();
                    }}
                />
                <TooltipGroup placement="bottom">
                    <Toolbar aria-label="Live view controls" className="ms-auto">
                        <LiveExpandButton expanded={expanded} onChange={onExpandedChange} />
                        {control ? null : <LiveCloseButton onClose={onClose} />}
                    </Toolbar>
                </TooltipGroup>
            </div>
            <LiveStage
                canvas={canvas}
                className="bg-surface-secondary border-separator flex-1 rounded-xl border"
                control={control}
                error={error}
                inputLabel="Control the remote screen. Shift Escape to give back control."
                keyboard={keyboard}
                ready={ready}
                send={send}
                onGiveBack={giveBack}
            />
            <div className="flex shrink-0 items-center justify-between gap-3">
                <div className="text-muted flex min-w-0 items-center gap-2 text-sm" role="status">
                    {ready ? <span className="bg-success size-1.5 shrink-0 rounded-full" /> : null}
                    <span className="truncate">{target.name}</span>
                    {control || (ready && target.phase === 'request') ? (
                        <span className="text-foreground shrink-0">
                            <span aria-hidden="true" className="text-muted me-2">
                                ·
                            </span>
                            {control ? 'You have control' : 'Waiting for you'}
                        </span>
                    ) : null}
                </div>
                {control ? (
                    <Tooltip>
                        <Button size="sm" onPress={giveBack} aria-keyshortcuts="Shift+Escape">
                            Give back to Agent
                        </Button>
                        <Tooltip.Content placement="top">
                            Give back control
                            <Kbd>Shift + Esc</Kbd>
                        </Tooltip.Content>
                    </Tooltip>
                ) : error ? (
                    <div className="flex shrink-0 gap-2">
                        <Button onPress={onSetup} size="sm" variant="ghost">
                            Check setup
                        </Button>
                        <Button onPress={onRetry} size="sm" variant="secondary">
                            Try again
                        </Button>
                    </div>
                ) : (
                    <Button isDisabled={!ready} onPress={() => send({ kind: 'take' })} size="sm">
                        Take over
                    </Button>
                )}
            </div>
        </LiveDialog>
    );
}
