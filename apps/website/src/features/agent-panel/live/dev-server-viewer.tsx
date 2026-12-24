import { Button, CloseButton, Tooltip } from '@heroui/react';
import { Globe02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroupContent } from '../../../components/ui/tooltip-group.tsx';
import { LiveStage } from './live-stage.tsx';
import { useLiveScreen } from './use-live-screen.ts';

interface DevServerPage {
    agentId: string;
    computerId: string;
    port: number;
    serverId: string;
}

export function DevServerViewer({ onClose, page }: { onClose: () => void; page: DevServerPage }) {
    const [attempt, retry] = React.useReducer((value: number) => value + 1, 0);
    const overlay = React.useRef<HTMLDialogElement>(null);
    React.useLayoutEffect(() => {
        const dialog = overlay.current;
        dialog?.showModal();
        return () => dialog?.close();
    }, []);
    return (
        <dialog
            ref={overlay}
            aria-label={`localhost:${page.port}`}
            className="bg-background text-foreground fixed inset-0 m-0 h-full max-h-none w-full max-w-none flex-col gap-3 border-0 p-3 open:flex"
            onCancel={(event) => {
                event.preventDefault();
                onClose();
            }}
        >
            <div className="flex items-center gap-2">
                <Icon aria-hidden="true" className="text-muted" icon={Globe02Icon} size={16} />
                <h2 className="min-w-0 flex-1 truncate text-sm font-semibold">
                    localhost:{page.port}
                </h2>
                <Tooltip>
                    <CloseButton aria-label="Close" onPress={onClose} />
                    <TooltipGroupContent>Close</TooltipGroupContent>
                </Tooltip>
            </div>
            <Page key={attempt} onRetry={retry} page={page} />
        </dialog>
    );
}

function Page({ onRetry, page }: { onRetry: () => void; page: DevServerPage }) {
    const { canvas, control, error, ready, send } = useLiveScreen(page, 'dev-server', page.port);
    const keyboard = React.useRef<HTMLTextAreaElement>(null);
    React.useEffect(() => {
        if (control) {
            keyboard.current?.focus();
        }
    }, [control]);
    return (
        <>
            <LiveStage
                canvas={canvas}
                control={control}
                error={error}
                inputLabel={`Page on localhost:${page.port}. Shift Escape to close.`}
                keyboard={keyboard}
                large
                ready={ready}
                send={send}
            />
            {error ? (
                <Button className="self-center" onPress={onRetry} size="sm" variant="secondary">
                    Try again
                </Button>
            ) : null}
        </>
    );
}
