import type * as React from 'react';
import { ResizablePaneRail } from '../../components/ui/resizable-pane-rail.tsx';
import { useTabPresence } from '../../hooks/desktop-tabs/tab-presence.ts';
import { useViewportBelow } from '../../hooks/use-viewport-below.ts';
import type { ServerDetail } from '../../lib/haus-server.tsx';
import { cn } from '../../lib/utils.ts';
import { type AgentPanelSubject, agentPanelKey } from './agent-panel-model.ts';
import { AgentPanelShortcut } from './agent-panel-shortcut.tsx';
import { useAgentPanelState } from './agent-panel-store.ts';
import { CaptainPanel } from './captain/captain-panel.tsx';
import { LiveListener } from './live/live-listener.tsx';
import { LivePanel } from './live/live-panel.tsx';
import { useLivePanel, setLiveOpen } from './live/live-state.ts';
import { LiveRequest } from './live/live-toggle.tsx';
import { TaskPanel } from './task/task-panel.tsx';
import { agentPanelWidthLimits, useAgentPanelWidth } from './use-agent-panel-width.ts';
export function AgentPanel({
    subject,
    server,
}: {
    subject: AgentPanelSubject;
    server: ServerDetail;
}) {
    const panelKey = agentPanelKey(subject);
    const { open } = useAgentPanelState(panelKey);
    const live = useLivePanel(panelKey);
    const { shown, focusedPane } = useTabPresence();
    const active = shown && focusedPane;
    return (
        <>
            <AgentPanelShortcut panelKey={panelKey} />
            {active ? <LiveListener serverId={server.id} subject={subject} /> : null}
            {active && live?.opened && live.target.serverId === server.id ? (
                <AgentPanelFrame label="Live view">
                    <LivePanel
                        key={live.target.computerId + live.target.agentId}
                        target={live.target}
                        onClose={() => setLiveOpen(panelKey, false)}
                    />
                </AgentPanelFrame>
            ) : open ? (
                subject.kind === 'captain' ? (
                    <AgentPanelFrame label="Captain panel">
                        <LiveRequest inPanel serverId={server.id} subject={subject} />
                        <CaptainPanel
                            agentId={subject.agentId}
                            panelKey={panelKey}
                            server={server}
                        />
                    </AgentPanelFrame>
                ) : (
                    <AgentPanelFrame label="Task panel">
                        <LiveRequest inPanel serverId={server.id} subject={subject} />
                        <TaskPanel server={server} shortId={subject.shortId} />
                    </AgentPanelFrame>
                )
            ) : null}
        </>
    );
}

function AgentPanelFrame({ children, label }: { children: React.ReactNode; label: string }) {
    const width = useAgentPanelWidth();
    const takeover = useViewportBelow(agentPanelTakeoverBelow);
    return (
        <aside
            aria-label={label}
            className={cn(
                'bg-background flex h-full min-h-0 flex-col',
                takeover ? 'absolute inset-0 z-[36]' : 'border-separator relative shrink-0 border-l'
            )}
            style={takeover ? undefined : { maxWidth: '50%', width: width.width }}
        >
            {takeover ? null : (
                <ResizablePaneRail
                    aria-label="Resize panel"
                    maxWidth={agentPanelWidthLimits.max}
                    minWidth={agentPanelWidthLimits.min}
                    onWidthChange={width.setWidth}
                    onWidthCommit={width.persistWidth}
                    side="left"
                    width={width.width}
                />
            )}
            {children}
        </aside>
    );
}

const agentPanelTakeoverBelow = 768;
