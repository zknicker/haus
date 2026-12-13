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

export function WindowBand({ children }: { children?: React.ReactNode }) {
    const desktop = useOptionalDesktopTabs() !== null;
    return (
        <div className="shell-window-band" data-window-drag-region="">
            <ThemeRoofline placement="band" />
            <WindowBandLead>
                {desktop ? <WindowHistoryButtons /> : null}
                {desktop ? <SidebarToggleButton /> : null}
            </WindowBandLead>
            {desktop ? <DesktopTabBand /> : children}
        </div>
    );
}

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
