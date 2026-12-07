import * as React from 'react';
import { createPortal } from 'react-dom';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { useTabId } from '../../hooks/desktop-tabs/tab-presence.ts';
import { cn } from '../../lib/utils.ts';
import { WebHistoryButtons } from './history-buttons.tsx';

type RegisterTopbar = (element: HTMLElement | null) => void;

const TopbarContext = React.createContext<HTMLElement | null>(null);
const RegisterTopbarContext = React.createContext<RegisterTopbar | null>(null);

/**
 * Owns one topbar's slot; wrap the layout that renders ShellTopbar. The web
 * has one around the Server layout; each desktop tab frame has its own.
 */
export function TopbarProvider({ children }: { children: React.ReactNode }) {
    const [container, setContainer] = React.useState<HTMLElement | null>(null);
    return (
        <RegisterTopbarContext value={setContainer}>
            <TopbarContext value={container}>{children}</TopbarContext>
        </RegisterTopbarContext>
    );
}

/**
 * The web's top band over the main column. Pages fill it through PageTopbar
 * (a `PageBand`, or a chat's identity). It leads with the shell's Back and
 * Forward, and keeps its height while a page registers nothing, so chrome
 * never jumps between routes. Inside a desktop tab it is the page header row
 * (`.page-header`, the sidebar header row's height): no chevrons, and it
 * collapses while its page leaves it empty.
 */
export function ShellTopbar() {
    const register = React.use(RegisterTopbarContext);
    const inTab = useTabId() !== null;
    return (
        <header
            className={cn(
                'app-shell-band flex shrink-0 items-center gap-3 px-3',
                inTab ? 'page-header' : 'h-[var(--app-shell-band-height)]',
                // Read off the slot's DOM, so a portal landing in it shows the
                // band in the same frame, with no registration effect to lag.
                // An inactive kept page's (hidden) scope does not count as content,
                // nor does an empty element (a PageBand whose parts all draw nothing).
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

/**
 * Gives one kept page its own region of the band, shown only while `active`. A page kept
 * mounted while hidden (`KeptChatViews`) still portals its band here, outside the hidden
 * view's own box, so its nodes would stay in the slot (defeating the empty-band collapse)
 * and on screen. So the hide is decided here, in the same commit that reveals the next page.
 */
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

/**
 * Portals its children into the page's topbar: the web's band, or on desktop
 * its tab's end of the tab row. Render one per routed page; children compose
 * `PageBand` (or a chat's identity) as usual.
 */
export function PageTopbar({ children }: { children: React.ReactNode }) {
    const container = React.use(TopbarContext);
    if (!container) {
        return null;
    }
    return createPortal(children, container);
}
