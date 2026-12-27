import { Button, Toolbar } from '@heroui/react';
import { BrowserIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { TooltipGroup } from '../../../components/ui/tooltip-group.tsx';
import { useBrowserView } from '../../../hooks/browser/browser-views-context.ts';
import { useTask } from '../../../hooks/tasks/use-task.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { BrowserPage } from '../../shell/browser-page.tsx';
import type { AgentPanelSubject } from '../agent-panel-model.ts';
import { BrowserRoutes } from './browser-routes.tsx';
import { LiveDialog, LiveDialogBar, LiveExpandButton } from './live-dialog.tsx';
import { LiveCloseButton } from './live-viewer-controls.tsx';
import { useSharedBrowser } from './use-shared-browser.ts';

export function SharedBrowserPanel({
    subject,
    server,
    onClose,
}: {
    subject: AgentPanelSubject;
    server: ServerDetail;
    onClose: () => void;
}) {
    const task = useTask(
        server.id,
        subject.kind === 'task' ? { shortId: subject.shortId } : undefined
    );
    const agentId = subject.kind === 'captain' ? subject.agentId : task.data?.agentId;
    const [shared, setShared] = React.useState(false);
    if (agentId && shared) {
        return <SharedTab key={agentId} agentId={agentId} serverId={server.id} onClose={onClose} />;
    }
    return (
        <div className="flex min-h-0 flex-1 flex-col gap-3 p-3">
            <LiveDialogBar title="Haus browser" icon={BrowserIcon}>
                <div className="ms-auto">
                    <LiveCloseButton onClose={onClose} />
                </div>
            </LiveDialogBar>
            <div className="bg-surface-secondary flex min-h-0 flex-1 flex-col overflow-auto rounded-xl p-6">
                <div className="m-auto flex w-full max-w-sm flex-col items-center gap-4">
                    <Icon icon={BrowserIcon} size={28} />
                    <div className="flex flex-col gap-1 text-center">
                        <h2 className="text-base font-semibold">Browse together</h2>
                        <p className="text-muted text-sm">
                            Your Agent can read and control a new tab on this device for your
                            requests in this chat. Closing the panel ends access and clears the
                            tab’s sign-ins.
                        </p>
                    </div>
                    <Button isDisabled={!agentId} onPress={() => setShared(true)}>
                        Share a new tab
                    </Button>
                    {agentId ? <BrowserRoutes agentId={agentId} server={server} /> : null}
                </div>
            </div>
        </div>
    );
}

function SharedTab({
    agentId,
    serverId,
    onClose,
}: {
    agentId: string;
    serverId: string;
    onClose: () => void;
}) {
    const shared = useSharedBrowser({ serverId, agentId });
    const tab = useBrowserView(shared.id);
    const [expanded, setExpanded] = React.useState(false);
    const origin = tab ? URL.parse(tab.url)?.origin : null;
    return (
        <LiveDialog label="Shared browser" large={expanded} onCancel={() => setExpanded(false)}>
            <LiveDialogBar
                title={origin && origin !== 'null' ? origin : 'Haus browser'}
                icon={BrowserIcon}
            >
                <TooltipGroup placement="bottom">
                    <Toolbar aria-label="Browser controls" className="ms-auto">
                        {tab?.popup && !shared.error ? (
                            <Button
                                size="sm"
                                variant="ghost"
                                isDisabled={shared.working}
                                onPress={shared.dismissPopup}
                            >
                                Close pop-up
                            </Button>
                        ) : null}
                        <LiveExpandButton expanded={expanded} onChange={setExpanded} />
                        <LiveCloseButton onClose={onClose} />
                    </Toolbar>
                </TooltipGroup>
            </LiveDialogBar>
            {tab && !shared.error ? (
                <BrowserPage
                    tab={tab}
                    shared
                    className="border-separator flex-1 overflow-hidden rounded-xl border"
                />
            ) : (
                <div
                    role="status"
                    className="bg-surface-secondary text-muted grid min-h-0 flex-1 place-content-center rounded-xl p-6 text-center text-sm"
                >
                    {shared.error ||
                        (shared.id
                            ? 'Ask your Agent to open a website in this chat.'
                            : 'Connecting…')}
                </div>
            )}
            {!shared.error ? (
                <div className="flex shrink-0 items-center justify-between gap-3">
                    <div
                        role="status"
                        className="text-muted flex min-w-0 items-center gap-2 text-sm"
                    >
                        {shared.id ? (
                            <span className="bg-success size-1.5 shrink-0 rounded-full" />
                        ) : null}
                        <span className="truncate">
                            {shared.control
                                ? 'You have control'
                                : shared.working
                                  ? 'Agent browsing'
                                  : 'Haus browser on this device'}
                        </span>
                    </div>
                    {shared.control ? (
                        <Button size="sm" onPress={shared.giveBack}>
                            Give back to Agent
                        </Button>
                    ) : (
                        <Button size="sm" isDisabled={!tab || shared.working} onPress={shared.take}>
                            Take over
                        </Button>
                    )}
                </div>
            ) : null}
        </LiveDialog>
    );
}
