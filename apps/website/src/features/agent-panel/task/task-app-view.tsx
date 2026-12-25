import { EmptyState } from '@heroui-pro/react';
import { Button } from '@heroui/react';
import { Globe02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useHeldBrowserViewId } from '../../../hooks/browser/held-browser-views.ts';
import { useDevServers } from '../../../hooks/dev-servers/use-dev-servers.ts';
import { useLocalComputerId } from '../../../hooks/repos/use-local-computer-id.ts';
import { cn } from '../../../lib/utils.ts';
import { BrowserPage } from '../../shell/browser-page.tsx';
import { useBrowserPage } from '../../shell/use-browser-page.ts';
import { LiveDialog, LiveDialogBar, LiveExpandButton } from '../live/live-dialog.tsx';
import { useLiveResize } from '../live/live-size.ts';
import { LiveStage } from '../live/live-stage.tsx';
import { useLiveScreen } from '../live/use-live-screen.ts';
import { taskAppPlace } from './task-panel-model.ts';

interface TaskApp {
    agentId: string;
    port: number;
    serverId: string;
    taskId: string;
}

export interface AppExpansion {
    expanded: boolean;
    onExpandedChange: (expanded: boolean) => void;
}

export function TaskAppView({ app, ...expansion }: AppExpansion & { app: TaskApp }) {
    const { port, serverId, taskId } = app;
    const localComputerId = useLocalComputerId(serverId);
    const servers = useDevServers({ serverId, taskId });
    if (!servers || localComputerId === undefined) {
        return null;
    }
    const { computerId, ports } = servers;
    if (!(computerId && ports.includes(port))) {
        return <AppStopped port={port} />;
    }
    return computerId === localComputerId ? (
        <LocalApp port={port} taskId={taskId} />
    ) : (
        <RemoteApp app={app} computerId={computerId} {...expansion} />
    );
}

function LocalApp({ port, taskId }: Pick<TaskApp, 'port' | 'taskId'>) {
    const { tab } = useBrowserPage({
        takesFocus: false,
        title: `localhost:${port}`,
        url: `http://localhost:${port}/`,
        viewId: useHeldBrowserViewId(taskAppPlace(taskId, port)),
    });
    return <BrowserPage className="min-h-0 flex-1" tab={tab} />;
}

function RemoteApp({
    app,
    computerId,
    expanded,
    onExpandedChange,
}: AppExpansion & { app: TaskApp; computerId: string }) {
    const [attempt, retry] = React.useReducer((value: number) => value + 1, 0);
    const title = `localhost:${app.port}`;
    return (
        <LiveDialog
            className={expanded ? undefined : 'p-0'}
            label={title}
            large={expanded}
            onCancel={() => onExpandedChange(false)}
        >
            {expanded ? (
                <LiveDialogBar icon={Globe02Icon} title={title}>
                    <LiveExpandButton expanded onChange={onExpandedChange} />
                </LiveDialogBar>
            ) : null}
            <RemoteScreen
                computerId={computerId}
                expanded={expanded}
                key={attempt}
                onRetry={retry}
                {...app}
            />
        </LiveDialog>
    );
}

function RemoteScreen({
    agentId,
    computerId,
    expanded,
    onRetry,
    port,
    serverId,
}: TaskApp & { computerId: string; expanded: boolean; onRetry: () => void }) {
    const { canvas, control, error, ready, send } = useLiveScreen(
        { agentId, computerId, serverId },
        'dev-server',
        port
    );
    useLiveResize(canvas, send);
    const keyboard = React.useRef<HTMLTextAreaElement>(null);
    React.useEffect(() => {
        if (control && expanded) {
            keyboard.current?.focus();
        }
    }, [control, expanded]);
    return (
        <>
            <LiveStage
                canvas={canvas}
                control={control}
                error={error}
                className={cn('flex-1', expanded && 'rounded-lg')}
                inputLabel={`Page on localhost:${port}`}
                keyboard={keyboard}
                ready={ready}
                send={send}
            />
            {error ? (
                <Button
                    className="mb-3 self-center"
                    onPress={onRetry}
                    size="sm"
                    variant="secondary"
                >
                    Try again
                </Button>
            ) : null}
        </>
    );
}

function AppStopped({ port }: { port: number }) {
    return (
        <EmptyState className="flex-1">
            <EmptyState.Header>
                <EmptyState.Media variant="icon">
                    <Icon aria-hidden="true" icon={Globe02Icon} />
                </EmptyState.Media>
                <EmptyState.Title>localhost:{port} is not running</EmptyState.Title>
            </EmptyState.Header>
        </EmptyState>
    );
}
