import * as React from 'react';
import { ResizablePaneRail } from '../../components/ui/resizable-pane-rail.tsx';
import { useStoredWidth } from '../../hooks/shell/stored-width.ts';
import { useViewportBelow } from '../../hooks/use-viewport-below.ts';
import { cn } from '../../lib/utils.ts';
import { beginDesktopPointerDrag } from '../shell/desktop-pane-drag.ts';
import { type PanelSize, panelTakesOverBelow, panelWidths } from './panel-widths.ts';

const maxWidths = {
    details: '50%',
    work: 'max(50%, calc(100% - 26rem))',
} as const satisfies Record<PanelSize, string>;

export function AgentPanelFrame({
    children,
    label,
    size,
}: {
    children: React.ReactNode;
    label: string;
    size: PanelSize;
}) {
    const store = panelWidths[size];
    const width = useStoredWidth(store);
    const panel = React.useRef<HTMLElement>(null);
    const takeover = useViewportBelow(panelTakesOverBelow);
    return (
        <aside
            aria-label={label}
            className={cn(
                'bg-background flex h-full min-h-0 flex-col',
                takeover ? 'absolute inset-0 z-[36]' : 'border-separator relative shrink-0 border-l'
            )}
            ref={panel}
            style={takeover ? undefined : { maxWidth: maxWidths[size], width }}
        >
            {takeover ? null : (
                <ResizablePaneRail
                    aria-label="Resize panel"
                    maxWidth={store.limits.max}
                    minWidth={store.limits.min}
                    onResizeStart={beginDesktopPointerDrag}
                    onWidthChange={store.set}
                    onWidthCommit={store.persist}
                    side="left"
                    width={Math.min(width, panel.current?.offsetWidth ?? width)}
                />
            )}
            {children}
        </aside>
    );
}
