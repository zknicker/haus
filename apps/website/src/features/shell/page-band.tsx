import * as React from 'react';
import { useTabId } from '../../hooks/desktop-tabs/tab-presence.ts';
import { BandBreadcrumbs } from './band-breadcrumbs.tsx';
import type { BandCrumb } from './band-trail.ts';
import { PageTopbar } from './shell-topbar.tsx';

/**
 * The header every content surface fills (Issues, Tasks, Drive, Search,
 * Activity, Settings, Agent pages): where you are or the page's own views on
 * the left, then the page's controls at the far end. Back and Forward are the
 * shell's, not the page's.
 *
 * Compose the slots directly:
 *
 * ```tsx
 * <PageBand>
 *     <PageBand.Trail crumbs={[filesCrumb, folderCrumb]} current={{ label: 'scripts' }} />
 *     <PageBand.Nav>…view tabs…</PageBand.Nav>
 *     <PageBand.Controls>…</PageBand.Controls>
 * </PageBand>
 * ```
 *
 * On the web it is the band row over the page. On desktop it is the page
 * header row at the top of the tab's content (`ShellTopbar` inside the tab
 * frame), the sidebar header row's height and midline. The title bar above
 * keeps only window chrome. The tab names the page, so the row carries no
 * title: the page's view tabs lead it, or a trail the page climbs its own
 * hierarchy with (`navigates`, Drive's folders, always shown and starting at
 * the section: "Drive › Captains › Tiny"), and its controls end it. A
 * page with nothing for the row leaves it collapsed.
 */
export function PageBand({ children }: { children: React.ReactNode }) {
    const inTab = useTabId() !== null;
    return (
        <PageTopbar>
            <BandPartContext value={inTab ? 'tab' : 'band'}>
                {/* With a centered slot the row becomes three columns, equal flexible
                    sides anchoring the center to the band's true middle. */}
                <div className="@container/band flex min-w-0 flex-1 items-center gap-3 [&:has(>[data-band-center])]:grid [&:has(>[data-band-center])]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                    {children}
                </div>
            </BandPartContext>
        </PageTopbar>
    );
}

/** Which header this render draws: the web's band row, or a desktop tab's page header. */
type BandPart = 'band' | 'tab';

const BandPartContext = React.createContext<BandPart>('band');

/** The band's trail: Haus › section › … › current page; a desktop tab's starts at the section. */
function PageBandTrail({
    children,
    crumbs = [],
    current,
    navigates = false,
}: {
    children?: React.ReactNode;
    /** The section first, then each step before the current page; empty when the page is the section. */
    crumbs?: readonly BandCrumb[];
    current?: BandCrumb | string;
    /**
     * The trail is how the page climbs its own hierarchy (Drive's folders), so
     * desktop keeps it, from the section down, even at the section itself.
     */
    navigates?: boolean;
}) {
    const inTab = React.use(BandPartContext) === 'tab';
    if (inTab && !navigates) {
        return null;
    }
    return (
        <BandBreadcrumbs
            crumbs={crumbs}
            current={typeof current === 'string' ? { label: current } : current}
            home={!inTab}
        >
            {children}
        </BandBreadcrumbs>
    );
}

/**
 * The page's own views (Issues' For you / Assigned to me …), leading the
 * desktop header row. The web band has no room beside its trail, so there the
 * page draws its views at the top of its body instead (`useTabId() === null`).
 */
function PageBandNav({ children }: { children: React.ReactNode }) {
    return React.use(BandPartContext) === 'tab' ? (
        <div className="flex min-w-0 items-center">{children}</div>
    ) : null;
}

/** A control centered on the band's true middle (Search's field), whatever the trail's width. */
function PageBandCenter({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex w-96 min-w-0 justify-center" data-band-center="">
            {children}
        </div>
    );
}

/** The page's controls, at the band's far end. */
function PageBandControls({ children }: { children: React.ReactNode }) {
    return <div className="ms-auto flex min-w-0 shrink-0 items-center gap-2">{children}</div>;
}

PageBand.Trail = PageBandTrail;
PageBand.Nav = PageBandNav;
PageBand.Center = PageBandCenter;
PageBand.Controls = PageBandControls;
