import { AppLayout } from '@heroui-pro/react';
import { SidebarLeftIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { createPortal } from 'react-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { usePane } from '../../hooks/desktop-panes/pane-presence.ts';
import { useAppSidebarOpen } from '../../hooks/shell/use-app-sidebar-open.ts';
import { ClosePaneButton } from './close-pane-button.tsx';
import { WebHistoryButtons } from './history-buttons.tsx';
import { WindowControls } from './window-controls.tsx';

type RegisterTopbar = (element: HTMLElement | null) => void;

const TopbarContext = React.createContext<HTMLElement | null>(null);
const RegisterTopbarContext = React.createContext<RegisterTopbar | null>(null);

export function TopbarProvider({ children }: { children: React.ReactNode }) {
    const [container, setContainer] = React.useState<HTMLElement | null>(null);
    return (
        <RegisterTopbarContext value={setContainer}>
            <TopbarContext value={container}>{children}</TopbarContext>
        </RegisterTopbarContext>
    );
}

export function ShellTopbar() {
    const register = React.use(RegisterTopbarContext);
    const pane = usePane();
    return (
        <header className="app-shell-topbar app-shell-band" data-window-drag-region="">
            {pane === null ? <WebLead /> : null}
            {pane === 'primary' ? <DesktopLead /> : null}
            <div
                className="flex min-w-0 flex-1 items-center"
                data-topbar-slot=""
                ref={register ?? undefined}
            />
            {pane === 'secondary' ? <ClosePaneButton /> : null}
        </header>
    );
}

function WebLead() {
    return (
        <>
            <AppLayout.MenuToggle aria-label="Show sidebar">
                <Icon aria-hidden="true" icon={SidebarLeftIcon} />
            </AppLayout.MenuToggle>
            <TooltipGroup placement="bottom">
                <WebHistoryButtons />
            </TooltipGroup>
        </>
    );
}

function DesktopLead() {
    return useAppSidebarOpen() ? null : <WindowControls />;
}

export function KeptTopbarScope({
    active,
    children,
}: {
    active: boolean;
    children: React.ReactNode;
}) {
    const slot = React.use(TopbarContext);
    const [container, setContainer] = React.useState<HTMLElement | null>(null);
    return (
        <>
            {slot
                ? createPortal(
                      <div
                          className="contents"
                          data-topbar-scope=""
                          hidden={!active}
                          ref={setContainer}
                      />,
                      slot
                  )
                : null}
            <TopbarContext value={slot ? container : null}>{children}</TopbarContext>
        </>
    );
}

export function PageTopbar({ children }: { children: React.ReactNode }) {
    const container = React.use(TopbarContext);
    if (!container) {
        return null;
    }
    return createPortal(children, container);
}
