import { Sidebar } from '@heroui-pro/react';
import * as React from 'react';
import { ResizablePaneRail } from '../../components/ui/resizable-pane-rail.tsx';
import {
    appSidebarWidthLimits,
    useAppSidebarWidth,
} from '../../hooks/shell/use-app-sidebar-width.ts';
import { HalloweenSky } from './halloween-sky.tsx';
import { SidebarTitlebarStrip } from './sidebar-titlebar-strip.tsx';
import { ThemeRoofline } from './theme-roofline/theme-roofline.tsx';

const sidebarDensity = 'var(--spacing-compact)';

export type ShellSidebarPageId = 'members' | 'server' | 'settings' | 'tasks';

export type SidebarSurface = 'macos-desktop' | 'web';

const SidebarSurfaceContext = React.createContext<SidebarSurface>('web');

export function useSidebarSurface() {
    return React.useContext(SidebarSurfaceContext);
}

interface ShellSidebarPageProps {
    ariaLabel: string;
    children: React.ReactNode;
    header?: React.ReactNode;
    value: ShellSidebarPageId;
}

export function ShellSidebar({
    activePage,
    children,
    footer,
    markHref,
    slug,
}: {
    activePage: ShellSidebarPageId;
    children: React.ReactNode;
    footer?: React.ReactNode;
    markHref?: string;
    slug: string;
}) {
    const sidebarWidth = useAppSidebarWidth();
    const surface = resolveSidebarSurface();
    let activePageContent: ShellSidebarPageProps | undefined;
    React.Children.forEach(children, (child) => {
        if (child === null) {
            return;
        }
        if (!React.isValidElement<ShellSidebarPageProps>(child)) {
            throw new Error('ShellSidebar children must be ShellSidebarPage descriptors.');
        }
        if (child.props.value === activePage) {
            activePageContent = child.props;
        }
    });

    if (!activePageContent) {
        throw new Error(`ShellSidebar is missing its active ${activePage} page.`);
    }

    return (
        <SidebarSurfaceContext.Provider value={surface}>
            <Sidebar aria-label={activePageContent.ariaLabel} className="relative">
                <ResizablePaneRail
                    aria-label="Resize sidebar"
                    maxWidth={appSidebarWidthLimits.max}
                    minWidth={appSidebarWidthLimits.min}
                    onResizeEnd={() => sidebarWidth.setResizing(false)}
                    onResizeStart={() => sidebarWidth.setResizing(true)}
                    onWidthChange={sidebarWidth.setWidth}
                    onWidthCommit={sidebarWidth.persistWidth}
                    side="right"
                    title="Resize sidebar"
                    width={sidebarWidth.width}
                />
                {surface === 'web' ? <HalloweenSky placement="sidebar" /> : null}
                {surface === 'web' ? <ThemeRoofline placement="sidebar" /> : null}
                <SidebarTitlebarStrip
                    leadsWithMark={surface === 'web'}
                    markHref={markHref}
                    slug={slug}
                />
                {activePageContent.header}
                <div
                    className="contents"
                    style={{ '--spacing': sidebarDensity } as React.CSSProperties}
                >
                    {activePageContent.children}
                </div>
                {footer ? <Sidebar.Footer>{footer}</Sidebar.Footer> : null}
            </Sidebar>
        </SidebarSurfaceContext.Provider>
    );
}

function resolveSidebarSurface() {
    if (typeof document === 'undefined') {
        return 'web' satisfies SidebarSurface;
    }
    return (
        document.documentElement.classList.contains('macos-electron') ? 'macos-desktop' : 'web'
    ) satisfies SidebarSurface;
}

export function ShellSidebarPage({ children }: ShellSidebarPageProps) {
    return children;
}

export function ShellSidebarPageContent({
    children,
    className,
    sourceTabId = null,
}: {
    children: React.ReactNode;
    className?: string;
    sourceTabId?: string | null;
}) {
    return (
        <Sidebar.Content className={className} data-source-tab-id={sourceTabId ?? undefined}>
            {children}
        </Sidebar.Content>
    );
}
