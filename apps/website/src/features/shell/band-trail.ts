import type { ReactNode } from 'react';

export interface BandCrumb {
    drop?: BandCrumbDrop;
    href?: string;
    identifier?: string;
    label: string;
    mark?: ReactNode;
    onPress?: () => void;
}

export interface BandCrumbDrop {
    accepts: (types: readonly string[]) => boolean;
    onDrop: () => void;
}

export interface CollapsedTrail {
    hidden: BandCrumb[];
    leading: BandCrumb[];
    trailing: BandCrumb[];
}

export function collapseTrail(crumbs: readonly BandCrumb[]): CollapsedTrail {
    if (crumbs.length <= 3) {
        return { hidden: [], leading: [...crumbs], trailing: [] };
    }
    return {
        hidden: crumbs.slice(1, -1),
        leading: crumbs.slice(0, 1),
        trailing: crumbs.slice(-1),
    };
}

export function crumbKey(crumb: BandCrumb): string {
    return crumb.href ?? crumb.label;
}
