import { type BulbSlot, bulbSlots, type Span } from './geometry.ts';

export type RooflinePlacement = 'band' | 'sidebar';

interface Fit {
    controls: string;
    lead: string | null;
    start: 'lead-end' | 'edge';
}

const fits: Record<RooflinePlacement, Fit> = {
    band: {
        controls: ':scope > .workspace-titlebar',
        lead: ':scope > .shell-window-band__lead',
        start: 'lead-end',
    },
    sidebar: {
        controls: ':scope > .app-shell-titlebar-strip',
        lead: null,
        start: 'edge',
    },
};

const controlSelector = '.workspace-tab, a[href], button, [role="button"], [role="tab"]';

export interface RooflineLayout {
    bulbs: readonly BulbSlot[];
    height: number;
    leadEnd: number | null;
    width: number;
}

export const emptyLayout: RooflineLayout = { bulbs: [], height: 0, leadEnd: null, width: 0 };

export function rooflineNeighbors(root: HTMLElement, placement: RooflinePlacement) {
    const fit = fits[placement];
    const parent = root.parentElement;
    const found = [fit.controls, fit.lead].map((selector) =>
        selector ? parent?.querySelector<HTMLElement>(selector) : null
    );
    return [
        ...new Set(found.filter((element) => element instanceof HTMLElement)),
    ] satisfies HTMLElement[];
}

export function measureRoofline(root: HTMLElement, placement: RooflinePlacement) {
    const fit = fits[placement];
    const box = root.getBoundingClientRect();
    const parent = root.parentElement;
    const skip: Span[] = [];
    const lead = fit.lead ? parent?.querySelector(fit.lead) : null;
    const leadEnd = lead ? lead.getBoundingClientRect().right - box.left : null;
    const start = fit.start === 'lead-end' && leadEnd !== null ? Math.max(leadEnd, 0) : 0;
    if (start > 0) {
        skip.push({ end: start, start: 0 });
    }
    const controls = parent?.querySelector(fit.controls);
    for (const control of controls?.querySelectorAll(controlSelector) ?? []) {
        const rect = control.getBoundingClientRect();
        if (rect.width > 0) {
            skip.push({ end: rect.right - box.left, start: rect.left - box.left });
        }
    }
    return {
        bulbs: bulbSlots({ skip, start, width: box.width }),
        height: box.height,
        leadEnd,
        width: box.width,
    } satisfies RooflineLayout;
}
