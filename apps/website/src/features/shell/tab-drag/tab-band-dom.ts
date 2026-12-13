import type { PaneSide } from '../../../hooks/desktop-tabs/desktop-tabs-model.ts';
import type { BandLayout, Point, Rect, RowLayout } from './tab-drag-geometry.ts';

export function measureBand(band: HTMLElement) {
    const rows = [...band.querySelectorAll<HTMLElement>('[data-tab-row]')].flatMap((row) => {
        const measured = measureRow(row);
        return measured ? [measured] : [];
    });
    return { band: rectOf(band), rows, viewportWidth: window.innerWidth } satisfies BandLayout;
}

export function tabElement(band: HTMLElement, tabId: string) {
    return band.querySelector<HTMLElement>(`[data-tab-id="${CSS.escape(tabId)}"]`);
}

export function typicalTabWidth(layout: BandLayout) {
    return layout.rows.flatMap((row) => row.tabs)[0]?.width ?? 160;
}

export function firstSlotPoint(layout: BandLayout, draggedTop: number) {
    const first = layout.rows[0];
    const left = first ? Math.min(...first.tabs.map((tab) => tab.left), first.bounds.right) : 0;
    return { x: Number.isFinite(left) ? left : 0, y: draggedTop } satisfies Point;
}

function measureRow(row: HTMLElement) {
    const key = row.dataset.tabRow;
    const list = row.querySelector<HTMLElement>('.workspace-tab-list');
    if (!(list && isPaneSide(key))) {
        return null;
    }
    const box = list.getBoundingClientRect().left + list.clientLeft;
    const origin = box - list.scrollLeft;
    const style = getComputedStyle(list);
    const padding = {
        left: Number.parseFloat(style.paddingLeft) || 0,
        right: Number.parseFloat(style.paddingRight) || 0,
    };
    const tabs = [...list.querySelectorAll<HTMLElement>('[data-tab-id]')].map((tab) => ({
        id: tab.dataset.tabId ?? '',
        left: origin + tab.offsetLeft,
        width: tab.offsetWidth,
    }));
    return {
        bounds: rectOf(row),
        gap: Number.parseFloat(style.columnGap) || 0,
        port: { left: box + padding.left, right: box + list.clientWidth - padding.right },
        row: key,
        start: origin + padding.left,
        tabs,
    } satisfies RowLayout | null;
}

function rectOf(element: Element) {
    const { bottom, left, right, top } = element.getBoundingClientRect();
    return { bottom, left, right, top } satisfies Rect;
}

function isPaneSide(value: string | undefined): value is PaneSide {
    return value === 'primary' || value === 'secondary';
}
