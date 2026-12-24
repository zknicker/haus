import { Sidebar } from '@heroui-pro/react';
import * as React from 'react';
import { ResizablePaneRail } from '../../components/ui/resizable-pane-rail.tsx';
import {
    appSidebarWidthLimits,
    useAppSidebarWidth,
} from '../../hooks/shell/use-app-sidebar-width.ts';
import { useIsDesktopApp } from '../../hooks/shell/use-is-desktop-app.ts';
import { HalloweenSky } from './halloween-sky.tsx';
import { SidebarMark } from './sidebar-mark.tsx';
import { ThemeRoofline } from './theme-roofline/theme-roofline.tsx';
import { WindowControls } from './window-controls.tsx';

const sidebarDensity = 'var(--spacing-compact)';

export type ShellSidebarPageId = 'members' | 'server' | 'settings' | 'tasks';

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
    const desktop = useIsDesktopApp();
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

    const content = (
        <>
            {activePageContent.header}
            <div
                className="contents"
                style={{ '--spacing': sidebarDensity } as React.CSSProperties}
            >
                {activePageContent.children}
            </div>
            {footer ? <Sidebar.Footer>{footer}</Sidebar.Footer> : null}
        </>
    );

    return (
        <>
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
                <HalloweenSky />
                <ThemeRoofline />
                <div className="app-shell-titlebar-strip" data-window-drag-region="">
                    {desktop ? <WindowControls /> : <SidebarMark markHref={markHref} slug={slug} />}
                </div>
                {content}
            </Sidebar>
            {desktop ? null : <Sidebar.Mobile>{content}</Sidebar.Mobile>}
        </>
    );
}

export function ShellSidebarPage({ children }: ShellSidebarPageProps) {
    return children;
}

export function ShellSidebarPageContent({
    children,
    className,
}: {
    children: React.ReactNode;
    className?: string;
}) {
    return <Sidebar.Content className={className}>{children}</Sidebar.Content>;
}
