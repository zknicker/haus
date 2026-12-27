import * as React from 'react';
import { useWindowSplit } from '../../../hooks/desktop-panes/use-window-split.ts';
import { useSubscriptionRestart } from '../../../hooks/realtime/use-subscription-restart.ts';
import { useTask } from '../../../hooks/tasks/use-task.ts';
import { useViewportBelow } from '../../../hooks/use-viewport-below.ts';
import { getDesktopBridge } from '../../../lib/desktop-bridge.ts';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import type { ServerDetail } from '../../../lib/haus-server.tsx';
import { type AgentPanelSubject, agentPanelKey } from '../agent-panel-model.ts';
import { panelTakesOverBelow } from '../panel-widths.ts';
import { setLiveTarget } from './live-state.ts';
import { SharedBrowserPanel } from './shared-browser-panel.tsx';

export function LiveListener({
    subject,
    server,
}: {
    subject: AgentPanelSubject;
    server: ServerDetail;
}) {
    const serverId = server.id;
    const task = useTask(
        serverId,
        subject.kind === 'task' ? { shortId: subject.shortId } : undefined
    ).data;
    const agentId = subject.kind === 'captain' ? subject.agentId : task?.agentId;
    return agentId ? (
        <>
            {getDesktopBridge()?.agentBrowser ? (
                <SharedBrowserPanel
                    server={server}
                    agentId={agentId}
                    panelKey={agentPanelKey(subject)}
                    key={serverId + agentId}
                />
            ) : null}
            <Activity
                agentId={agentId}
                serverId={serverId}
                panelKey={agentPanelKey(subject)}
                key={'live' + serverId + agentId}
            />
        </>
    ) : null;
}

function Activity({
    agentId,
    serverId,
    panelKey,
}: {
    agentId: string;
    serverId: string;
    panelKey: string;
}) {
    const split = useWindowSplit();
    const coversChat = useViewportBelow(panelTakesOverBelow);
    const restart = useSubscriptionRestart('browser.onLive', serverId, undefined, agentId);
    const { reset } = hausTrpc.browser.onLive.useSubscription(
        { serverId, agentId },
        {
            enabled: restart.open,
            onStarted: restart.started,
            onData: (target) =>
                setLiveTarget(
                    panelKey,
                    target,
                    !split && !coversChat && !document.hidden && document.hasFocus()
                ),
            onComplete: () => {
                setLiveTarget(panelKey, null);
                restart.completed(reset);
            },
            onError: (error) => {
                setLiveTarget(panelKey, null);
                restart.failed(error, reset);
            },
        }
    );
    React.useEffect(() => () => setLiveTarget(panelKey, null), [panelKey]);
    return null;
}
