import { Button, Toolbar } from '@heroui/react';
import { BrowserIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { TooltipGroup } from '../../../components/ui/tooltip-group.tsx';
import { useBrowserView } from '../../../hooks/browser/browser-views-context.ts';
import { useAppForegrounded } from '../../../hooks/shell/use-app-foregrounded.ts';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { BrowserPage } from '../../shell/browser-page.tsx';
import { AgentPanelFrame } from '../agent-panel-frame.tsx';
import { BrowserRoutes } from './browser-routes.tsx';
import { LiveDialog, LiveDialogBar, LiveExpandButton } from './live-dialog.tsx';
import { setBrowserOpen, useBrowserOpen } from './live-state.ts';
import { LiveCloseButton } from './live-viewer-controls.tsx';
import { useSharedBrowser } from './use-shared-browser.ts';

interface Props {
    server: ServerDetail;
    agentId: string;
    panelKey: string;
}
export function SharedBrowserPanel(props: Props) {
    const opened = useBrowserOpen(props.panelKey);
    const foreground = useAppForegrounded();
    return opened || foreground ? <BrowserHost {...props} opened={opened} /> : null;
}

function BrowserHost({ agentId, server, panelKey, opened }: Props & { opened: boolean }) {
    const shared = useSharedBrowser({ serverId: server.id, agentId }, opened, () =>
        setBrowserOpen(panelKey, true)
    );
    return opened ? (
        <AgentPanelFrame label="Haus browser" size="work">
            <SharedTab
                shared={shared}
                server={server}
                agentId={agentId}
                onClose={() => setBrowserOpen(panelKey, false)}
            />
        </AgentPanelFrame>
    ) : null;
}

function SharedTab({
    shared,
    server,
    agentId,
    onClose,
}: {
    shared: ReturnType<typeof useSharedBrowser>;
    server: ServerDetail;
    agentId: string;
    onClose: () => void;
}) {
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
                        {!expanded ? (
                            <BrowserRoutes
                                server={server}
                                agentId={agentId}
                                toolbar
                                clear={shared.clear}
                            />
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
                    {shared.error ? (
                        <div className="flex flex-col items-center gap-2">
                            {shared.error}
                            <Button size="sm" onPress={shared.retry}>
                                Reconnect
                            </Button>
                        </div>
                    ) : shared.id ? (
                        'Ask your Agent to show you a page. It will open here.'
                    ) : (
                        'Connecting…'
                    )}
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
