import type * as React from 'react';
import { usePanePresence } from '../../hooks/desktop-panes/pane-presence.ts';
import type { ServerDetail } from '../../lib/haus-server.tsx';
import { AgentPanelFrame } from './agent-panel-frame.tsx';
import { type AgentPanelSubject, agentPanelKey } from './agent-panel-model.ts';
import { AgentPanelShortcut } from './agent-panel-shortcut.tsx';
import { CaptainPanel } from './captain/captain-panel.tsx';
import { LiveListener } from './live/live-listener.tsx';
import { LivePanel } from './live/live-panel.tsx';
import { setLiveOpen, useLivePanel, setBrowserOpen, useBrowserOpen } from './live/live-state.ts';
import { SharedBrowserPanel } from './live/shared-browser-panel.tsx';
import type { PanelSize } from './panel-widths.ts';
import { useCaptainPanel } from './use-captain-panel.ts';

export function CaptainSidePanel({ agentId, server }: { agentId: string; server: ServerDetail }) {
    const subject = { agentId, kind: 'captain' } satisfies AgentPanelSubject;
    const panelKey = agentPanelKey(subject);
    const { open, toggle } = useCaptainPanel(panelKey);
    return (
        <AgentSidePanel
            label="Captain panel"
            onToggle={toggle}
            open={open}
            server={server}
            size="details"
            subject={subject}
        >
            <CaptainPanel agentId={agentId} panelKey={panelKey} server={server} />
        </AgentSidePanel>
    );
}

export function AgentSidePanel({
    children,
    label,
    onToggle,
    open,
    server,
    size,
    subject,
}: {
    children: React.ReactNode;
    label: string;
    onToggle: () => void;
    open: boolean;
    server: ServerDetail;
    size: PanelSize;
    subject: AgentPanelSubject;
}) {
    const panelKey = agentPanelKey(subject);
    const browser = useBrowserOpen(panelKey);
    const live = useLivePanel(panelKey);
    const { shown, focusedPane } = usePanePresence();
    const active = shown && focusedPane;
    return (
        <>
            <AgentPanelShortcut onToggle={onToggle} />
            {active ? <LiveListener serverId={server.id} subject={subject} /> : null}
            {active && browser ? (
                <AgentPanelFrame label="Haus browser" size="work">
                    <SharedBrowserPanel
                        subject={subject}
                        server={server}
                        onClose={() => setBrowserOpen(panelKey, false)}
                        key={server.id + panelKey}
                    />
                </AgentPanelFrame>
            ) : active && live?.opened && live.target.serverId === server.id ? (
                <AgentPanelFrame label="Live view" size="work">
                    <LivePanel
                        key={live.target.computerId + live.target.agentId}
                        target={live.target}
                        onClose={() => setLiveOpen(panelKey, false)}
                    />
                </AgentPanelFrame>
            ) : open ? (
                <AgentPanelFrame label={label} size={size}>
                    {children}
                </AgentPanelFrame>
            ) : null}
        </>
    );
}
