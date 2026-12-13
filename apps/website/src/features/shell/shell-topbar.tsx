import * as React from 'react';
import { createPortal } from 'react-dom';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { useTabId } from '../../hooks/desktop-tabs/tab-presence.ts';
import { cn } from '../../lib/utils.ts';
import { WebHistoryButtons } from './history-buttons.tsx';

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
    const inTab = useTabId() !== null;
    return (
        <header
            className={cn(
                'app-shell-band flex shrink-0 items-center gap-3 px-3',
                inTab ? 'page-header' : 'h-[var(--app-shell-band-height)]',
                inTab &&
                    '[&:not(:has(>[data-topbar-slot]>:not([data-topbar-scope]):not(:empty),>[data-topbar-slot]>[data-topbar-scope]:not([hidden])>:not(:empty)))]:hidden'
            )}
            data-window-drag-region={inTab ? undefined : ''}
        >
            {inTab ? null : (
                <TooltipGroup placement="bottom">
                    <WebHistoryButtons />
                </TooltipGroup>
            )}
            <div
                className="flex min-w-0 flex-1 items-center"
                data-topbar-slot=""
                ref={register ?? undefined}
            />
        </header>
    );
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
