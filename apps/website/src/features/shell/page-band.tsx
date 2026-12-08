import * as React from 'react';
import { useTabId } from '../../hooks/desktop-tabs/tab-presence.ts';
import { BandBreadcrumbs } from './band-breadcrumbs.tsx';
import type { BandCrumb } from './band-trail.ts';
import { PageTopbar } from './shell-topbar.tsx';

export function PageBand({ children }: { children: React.ReactNode }) {
    const inTab = useTabId() !== null;
    return (
        <PageTopbar>
            <BandPartContext value={inTab ? 'tab' : 'band'}>
                <div className="@container/band flex min-w-0 flex-1 items-center gap-3 [&:has(>[data-band-center])]:grid [&:has(>[data-band-center])]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                    {children}
                </div>
            </BandPartContext>
        </PageTopbar>
    );
}

type BandPart = 'band' | 'tab';

const BandPartContext = React.createContext<BandPart>('band');

function PageBandTrail({
    children,
    crumbs = [],
    current,
    navigates = false,
}: {
    children?: React.ReactNode;
    crumbs?: readonly BandCrumb[];
    current?: BandCrumb | string;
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

function PageBandNav({ children }: { children: React.ReactNode }) {
    return React.use(BandPartContext) === 'tab' ? (
        <div className="flex min-w-0 items-center">{children}</div>
    ) : null;
}

function PageBandCenter({ children }: { children: React.ReactNode }) {
    return (
        <div className="flex w-96 min-w-0 justify-center" data-band-center="">
            {children}
        </div>
    );
}

function PageBandControls({ children }: { children: React.ReactNode }) {
    return <div className="ms-auto flex min-w-0 shrink-0 items-center gap-2">{children}</div>;
}

PageBand.Trail = PageBandTrail;
PageBand.Nav = PageBandNav;
PageBand.Center = PageBandCenter;
PageBand.Controls = PageBandControls;
