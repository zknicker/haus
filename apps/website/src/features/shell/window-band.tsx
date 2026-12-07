import * as React from 'react';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import {
    useDesktopTabs,
    useOptionalDesktopTabs,
} from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { useAppSidebarWidth } from '../../hooks/shell/use-app-sidebar-width.ts';
import { HalloweenSky } from './halloween-sky.tsx';
import { WindowHistoryButtons } from './history-buttons.tsx';
import { SidebarToggleButton } from './sidebar-toggle-button.tsx';
import { TabRowsDrag } from './tab-drag/tab-rows-drag.tsx';
import { ThemeRoofline } from './theme-roofline/theme-roofline.tsx';
import { useSplitRowGeometry } from './use-split-row-geometry.ts';
import { WorkspaceTabStrip } from './workspace-tab-strip.tsx';

/**
 * The desktop window's full-width band: a leading segment over the icon rail
 * and the sidebar that holds the traffic lights, the window's Back and
 * Forward, and the sidebar toggle, then the tab rows (DesktopTabBand) from the
 * sidebar's edge on. The web keeps its topbar inside the main column instead.
 */
export function WindowBand({
    children,
}: {
    /** Band content before the desktop tabs provider mounts; ignored once it does. */
    children?: React.ReactNode;
}) {
    const desktop = useOptionalDesktopTabs() !== null;
    // The window's one drag region; its controls opt out on themselves (shell.css).
    return (
        <div className="shell-window-band" data-window-drag-region="">
            {/* Spans the whole band, behind the lead and the tab rows alike. */}
            <ThemeRoofline placement="band" />
            <WindowBandLead>
                {desktop ? <WindowHistoryButtons /> : null}
                {desktop ? <SidebarToggleButton /> : null}
            </WindowBandLead>
            {desktop ? <DesktopTabBand /> : children}
        </div>
    );
}

/**
 * The desktop tab rows (ADR 0039): one row per pane, each as wide as its pane
 * below, so the second row starts on the divider's line.
 */
function DesktopTabBand() {
    const { primary, secondary } = useDesktopTabs().state;
    const twoRows = secondary !== null;
    const band = React.useRef<HTMLElement | null>(null);
    useSplitRowGeometry(band, twoRows);
    return (
        <header
            className="workspace-titlebar app-shell-band"
            data-split={twoRows || undefined}
            ref={band}
        >
            <TabRowsDrag band={band}>
                {primary ? (
                    <WorkspaceTabStrip label={twoRows ? 'Left pane tabs' : 'Tabs'} pane="primary" />
                ) : null}
                {secondary ? <WorkspaceTabStrip label="Right pane tabs" pane="secondary" /> : null}
            </TabRowsDrag>
        </header>
    );
}

/**
 * The one band part that follows the sidebar width at pointer rate during a
 * resize: the traffic lights, Back and Forward beside them, and the sidebar
 * toggle at its end, just left of the sidebar's edge. It keeps the sidebar's
 * width while the sidebar is hidden, so nothing on it moves.
 */
function WindowBandLead({ children }: { children: React.ReactNode }) {
    const sidebarWidth = useAppSidebarWidth();
    return (
        <div
            className="shell-window-band__lead app-shell-band"
            style={{ '--app-sidebar-width': `${sidebarWidth.width}px` } as React.CSSProperties}
        >
            <HalloweenSky placement="band" />
            <TooltipGroup placement="bottom">{children}</TooltipGroup>
        </div>
    );
}
