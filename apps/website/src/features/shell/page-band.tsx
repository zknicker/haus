import type * as React from 'react';
import { BandBreadcrumbs } from './band-breadcrumbs.tsx';
import type { BandCrumb } from './band-trail.ts';
import { PageTopbar } from './shell-topbar.tsx';

export function PageBand({ children }: { children: React.ReactNode }) {
    return (
        <PageTopbar>
            <div className="@container/band flex min-w-0 flex-1 items-center gap-3 [&:has(>[data-band-center])]:grid [&:has(>[data-band-center])]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                {children}
            </div>
        </PageTopbar>
    );
}

function PageBandTrail({
    children,
    crumbs = [],
    current,
}: {
    children?: React.ReactNode;
    crumbs?: readonly BandCrumb[];
    current?: BandCrumb | string;
}) {
    return (
        <BandBreadcrumbs
            crumbs={crumbs}
            current={typeof current === 'string' ? { label: current } : current}
        >
            {children}
        </BandBreadcrumbs>
    );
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
PageBand.Center = PageBandCenter;
PageBand.Controls = PageBandControls;
